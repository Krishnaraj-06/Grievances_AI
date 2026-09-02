"""
Issue Manager: orchestrates complaint ingestion → fusion → candidate issue creation/update.
"""
from __future__ import annotations
import logging
from datetime import datetime, timezone
from typing import Optional
from uuid import UUID
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, text, func
from geoalchemy2.functions import ST_MakePoint, ST_SetSRID, ST_X, ST_Y, ST_Distance
from app.models.models import Complaint, CandidateIssue, IssueComplaint, AuthorityAction, FeedbackLog
from app.services.fusion import ComplaintSignal, compute_fusion, compute_impact_score, FusionResult
from app.services.nlp import process_complaint_text
from app.services.embedding import get_embedding
from app.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

VULNERABLE_KEYWORDS = ["school", "hospital", "playground", "park", "market", "station"]


async def ingest_complaint(db: AsyncSession, complaint: Complaint) -> dict:
    """Full pipeline: NLP → embed → retrieve candidates → fuse → attach/create issue."""

    # 1. NLP enrichment
    nlp = await process_complaint_text(complaint.original_text, complaint.language)
    complaint.normalized_text = nlp["normalized_text"]
    complaint.language = nlp["language"]
    complaint.category = nlp["category"]
    complaint.department = nlp["department"]
    complaint.severity = nlp["severity"]
    complaint.entities = nlp["entities"]

    # 2. Embedding
    embed_text = complaint.normalized_text or complaint.original_text
    embedding = await get_embedding(embed_text)
    complaint.embedding = embedding

    db.add(complaint)
    await db.flush()

    if embedding is None:
        await db.commit()
        return {"status": "stored", "issue_id": None, "message": "Embedding unavailable — stored for manual review"}

    # 3. Vector nearest-neighbor retrieval (top-20 semantically similar)
    # lat/lon are transient attrs set before ingest (not DB columns)
    lat = getattr(complaint, 'latitude', None)
    lon = getattr(complaint, 'longitude', None)

    # Fallback: read from geography column if transient attrs missing
    if (lat is None or lon is None) and complaint.location is not None:
        coord_result = await db.execute(
            text("SELECT ST_X(location::geometry), ST_Y(location::geometry) FROM complaints WHERE id = :id"),
            {"id": str(complaint.id)}
        )
        row = coord_result.fetchone()
        if row:
            lon, lat = row[0], row[1]

    embedding_str = "[" + ",".join(str(x) for x in embedding) + "]"
    similar_q = await db.execute(
        text("""
            SELECT c.id, c.category, c.department, c.severity, c.entities, c.created_at,
                   ST_X(c.location::geometry) as lon, ST_Y(c.location::geometry) as lat,
                   1 - (c.embedding <=> CAST(:emb AS vector)) as sem_sim
            FROM complaints c
            WHERE c.id != CAST(:cid AS uuid)
              AND c.embedding IS NOT NULL
              AND 1 - (c.embedding <=> CAST(:emb AS vector)) > 0.3
            ORDER BY c.embedding <=> CAST(:emb AS vector)
            LIMIT 20
        """),
        {"emb": embedding_str, "cid": str(complaint.id)}
    )
    candidates = similar_q.fetchall()

    if not candidates:
        await db.commit()
        return {"status": "stored", "issue_id": None, "message": "No similar complaints found — new candidate pending"}

    # 4. Multi-signal fusion against each candidate
    c1 = ComplaintSignal(
        id=str(complaint.id),
        embedding=embedding,
        latitude=lat,
        longitude=lon,
        category=complaint.category or "general complaint",
        department=complaint.department or "General Administration",
        severity=complaint.severity or 3,
        entities=complaint.entities or [],
        created_at=complaint.created_at or datetime.utcnow(),
    )

    best_issue_id: Optional[UUID] = None
    best_score: float = 0.0
    best_fusion: Optional[FusionResult] = None

    for row in candidates:
        c2 = ComplaintSignal(
            id=str(row.id),
            embedding=None,  # not needed for fusion, sem_sim already computed
            latitude=row.lat,
            longitude=row.lon,
            category=row.category or "general complaint",
            department=row.department or "General Administration",
            severity=row.severity or 3,
            entities=row.entities or [],
            created_at=row.created_at,
        )
        # Override semantic with DB-computed cosine
        fusion = compute_fusion(c1, c2)
        fusion.semantic_score = round(float(row.sem_sim), 4)
        # Recompute total with actual semantic
        w = settings
        fusion.relationship_score = round(
            w.WEIGHT_SEMANTIC * fusion.semantic_score
            + w.WEIGHT_SPATIAL * fusion.spatial_score
            + w.WEIGHT_CATEGORY * fusion.category_score
            + w.WEIGHT_TEMPORAL * fusion.temporal_score
            + w.WEIGHT_ENTITY * fusion.entity_score,
            4
        )

        if fusion.relationship_score < settings.FUSION_THRESHOLD:
            continue

        # Find existing issue this complaint belongs to
        link_q = await db.execute(
            select(IssueComplaint).where(IssueComplaint.complaint_id == row.id)
        )
        link = link_q.scalars().first()
        if link and fusion.relationship_score > best_score:
            best_score = fusion.relationship_score
            best_issue_id = link.issue_id
            best_fusion = fusion

    # 5. Attach to existing issue or create new one
    if best_issue_id:
        issue = await db.get(CandidateIssue, best_issue_id)
        if issue:
            await _attach_to_issue(db, issue, complaint, best_fusion, lat, lon)
            await db.commit()
            return {"status": "linked", "issue_id": str(best_issue_id), "score": best_score}

    # Create new candidate issue
    new_issue = await _create_candidate_issue(db, complaint, lat, lon)
    await db.commit()
    return {"status": "new_issue", "issue_id": str(new_issue.id)}


async def _attach_to_issue(
    db: AsyncSession,
    issue: CandidateIssue,
    complaint: Complaint,
    fusion: FusionResult,
    lat: Optional[float],
    lon: Optional[float],
):
    # Add link
    link = IssueComplaint(
        issue_id=issue.id,
        complaint_id=complaint.id,
        relationship_score=fusion.relationship_score,
        signal_breakdown={
            "semantic": fusion.semantic_score,
            "spatial": fusion.spatial_score,
            "category": fusion.category_score,
            "temporal": fusion.temporal_score,
            "entity": fusion.entity_score,
            "total": fusion.relationship_score,
            "warnings": fusion.warnings,
            "distance_m": fusion.spatial_distance_m,
        }
    )
    db.add(link)

    # Update issue stats
    issue.complaint_count = (issue.complaint_count or 0) + 1
    issue.updated_at = datetime.utcnow()

    # Recalculate confidence as avg relationship score
    all_links_q = await db.execute(
        select(IssueComplaint.relationship_score).where(IssueComplaint.issue_id == issue.id)
    )
    scores = [r[0] for r in all_links_q.fetchall()] + [fusion.relationship_score]
    issue.confidence = round(sum(scores) / len(scores), 4)

    # Temporal span
    dates_q = await db.execute(
        text("""
            SELECT MIN(c.created_at), MAX(c.created_at)
            FROM complaints c
            JOIN issue_complaints ic ON ic.complaint_id = c.id
            WHERE ic.issue_id = :iid
        """),
        {"iid": str(issue.id)}
    )
    date_row = dates_q.fetchone()
    if date_row and date_row[0] and date_row[1]:
        span = (date_row[1] - date_row[0]).total_seconds() / 86400
        issue.temporal_span_days = round(span, 2)

    # Update centroid location
    if lat and lon:
        issue.location = f"SRID=4326;POINT({lon} {lat})"

    # Recalculate impact
    has_vuln = any(kw in (issue.location_name or "").lower() for kw in VULNERABLE_KEYWORDS)
    impact, priority = compute_impact_score(
        severity=complaint.severity or 3,
        complaint_count=issue.complaint_count,
        temporal_span_days=issue.temporal_span_days,
        radius_meters=issue.radius_meters,
        has_vulnerable_location=has_vuln,
    )
    issue.impact_score = impact
    issue.priority = priority

    # Update evidence
    issue.evidence = _build_evidence(issue, fusion)
    complaint.status = "linked"
    db.add(issue)


async def _create_candidate_issue(
    db: AsyncSession,
    complaint: Complaint,
    lat: Optional[float],
    lon: Optional[float],
) -> CandidateIssue:
    has_vuln = any(kw in (complaint.location_name or "").lower() for kw in VULNERABLE_KEYWORDS)
    impact, priority = compute_impact_score(
        severity=complaint.severity or 3,
        complaint_count=1,
        temporal_span_days=0,
        radius_meters=300,
        has_vulnerable_location=has_vuln,
    )

    title = await _generate_issue_title(complaint)

    issue = CandidateIssue(
        title=title,
        summary=complaint.normalized_text or complaint.original_text,
        category=complaint.category,
        department=complaint.department,
        confidence=0.5,
        impact_score=impact,
        priority=priority,
        location=f"SRID=4326;POINT({lon} {lat})" if lat and lon else None,
        radius_meters=300.0,
        location_name=complaint.location_name,
        status="candidate",
        complaint_count=1,
        temporal_span_days=0.0,
        evidence={
            "complaint_count": 1,
            "categories": [complaint.category],
            "departments": [complaint.department],
            "signals": [],
        },
    )
    db.add(issue)
    await db.flush()

    link = IssueComplaint(
        issue_id=issue.id,
        complaint_id=complaint.id,
        relationship_score=1.0,
        signal_breakdown={"note": "seed complaint for this issue"},
    )
    db.add(link)
    complaint.status = "linked"
    return issue


async def _generate_issue_title(complaint: Complaint) -> str:
    """Generate a concise issue title using LLM or keyword fallback."""
    if settings.OPENAI_API_KEY:
        try:
            import openai, json
            client = openai.AsyncOpenAI(api_key=settings.OPENAI_API_KEY)
            resp = await client.chat.completions.create(
                model="gpt-4o-mini",
                messages=[{
                    "role": "user",
                    "content": f'Generate a concise civic issue title (max 8 words) for: "{complaint.original_text}". Return JSON: {{"title": "..."}}'
                }],
                temperature=0,
                response_format={"type": "json_object"},
            )
            return json.loads(resp.choices[0].message.content).get("title", "Civic Issue")
        except Exception:
            pass

    # Fallback: category + location
    loc = complaint.location_name or "Area"
    cat = (complaint.category or "civic issue").title()
    return f"{cat} — {loc}"


def _build_evidence(issue: CandidateIssue, latest_fusion: FusionResult) -> dict:
    return {
        "complaint_count": issue.complaint_count,
        "confidence_basis": "Average multi-signal fusion score across linked complaints",
        "spatial_note": f"Complaints within ~{issue.radius_meters:.0f}m radius",
        "temporal_note": f"Reports span {issue.temporal_span_days:.1f} days",
        "latest_signals": {
            "semantic": latest_fusion.semantic_score,
            "spatial": latest_fusion.spatial_score,
            "category": latest_fusion.category_score,
            "temporal": latest_fusion.temporal_score,
            "entity": latest_fusion.entity_score,
        },
        "warnings": latest_fusion.warnings,
        "ai_note": "AI identified this candidate issue based on available evidence. Authority validation required.",
    }
