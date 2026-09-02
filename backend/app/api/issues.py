from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, text, update
from datetime import datetime
from typing import Optional, List
from uuid import UUID
from app.database import get_db
from app.models.models import CandidateIssue, IssueComplaint, AuthorityAction, Complaint, FeedbackLog
from app.schemas.schemas import AuthorityActionCreate, MergeRequest

router = APIRouter(prefix="/issues", tags=["issues"])


@router.get("/")
async def list_issues(
    status: Optional[str] = None,
    priority: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 50,
    db: AsyncSession = Depends(get_db)
):
    base_q = """
        SELECT id, title, summary, category, department, confidence, impact_score,
               priority, location_name, status, complaint_count, temporal_span_days,
               radius_meters, evidence, created_at, updated_at,
               ST_X(location::geometry) as lon, ST_Y(location::geometry) as lat
        FROM candidate_issues
    """
    conditions = []
    params: dict = {"lim": limit}
    if status:
        conditions.append("status = :status")
        params["status"] = status
    if priority:
        conditions.append("priority = :priority")
        params["priority"] = priority
    if search:
        conditions.append("(title ILIKE :search OR location_name ILIKE :search OR category ILIKE :search OR department ILIKE :search)")
        params["search"] = f"%{search}%"
    if conditions:
        base_q += " WHERE " + " AND ".join(conditions)
    base_q += " ORDER BY impact_score DESC, created_at DESC LIMIT :lim"
    result = await db.execute(text(base_q), params)
    rows = result.fetchall()
    return [_issue_row_to_dict(r) for r in rows]


@router.get("/stats")
async def issue_stats(db: AsyncSession = Depends(get_db)):
    result = await db.execute(text("""
        SELECT
            COUNT(*) as total,
            COUNT(CASE WHEN status = 'candidate' THEN 1 END) as candidate,
            COUNT(CASE WHEN status = 'verified' THEN 1 END) as verified,
            COUNT(CASE WHEN status = 'rejected' THEN 1 END) as rejected,
            COUNT(CASE WHEN priority = 'CRITICAL' THEN 1 END) as critical,
            COUNT(CASE WHEN priority = 'HIGH' THEN 1 END) as high
        FROM candidate_issues
    """))
    row = result.fetchone()
    return {
        "total": row.total,
        "candidate": row.candidate,
        "verified": row.verified,
        "rejected": row.rejected,
        "critical": row.critical,
        "high": row.high,
    }


@router.get("/{issue_id}")
async def get_issue(issue_id: UUID, db: AsyncSession = Depends(get_db)):
    q = text("""
        SELECT id, title, summary, category, department, confidence, impact_score,
               priority, location_name, status, complaint_count, temporal_span_days,
               radius_meters, evidence, created_at, updated_at,
               ST_X(location::geometry) as lon, ST_Y(location::geometry) as lat
        FROM candidate_issues WHERE id = :id
    """)
    result = await db.execute(q, {"id": str(issue_id)})
    row = result.fetchone()
    if not row:
        raise HTTPException(404, "Issue not found")

    issue_dict = _issue_row_to_dict(row)

    # Fetch linked complaints with signal breakdowns
    complaints_q = await db.execute(text("""
        SELECT c.id, c.original_text, c.normalized_text, c.language, c.category,
               c.department, c.severity, c.location_name, c.entities, c.status,
               c.location_confidence, c.created_at,
               ST_X(c.location::geometry) as lon, ST_Y(c.location::geometry) as lat,
               ic.relationship_score, ic.signal_breakdown
        FROM complaints c
        JOIN issue_complaints ic ON ic.complaint_id = c.id
        WHERE ic.issue_id = :iid
        ORDER BY ic.relationship_score DESC
    """), {"iid": str(issue_id)})
    complaint_rows = complaints_q.fetchall()

    issue_dict["complaints"] = [
        {
            "id": str(r.id),
            "original_text": r.original_text,
            "normalized_text": r.normalized_text,
            "language": r.language,
            "category": r.category,
            "department": r.department,
            "severity": r.severity,
            "location_name": r.location_name,
            "entities": r.entities or [],
            "status": r.status,
            "location_confidence": r.location_confidence,
            "created_at": r.created_at.isoformat() if r.created_at else None,
            "latitude": r.lat,
            "longitude": r.lon,
            "relationship_score": r.relationship_score,
            "signal_breakdown": r.signal_breakdown or {},
        }
        for r in complaint_rows
    ]

    # Audit trail
    audit_q = await db.execute(text("""
        SELECT action, officer, reason, metadata, created_at
        FROM authority_actions WHERE issue_id = :iid ORDER BY created_at DESC
    """), {"iid": str(issue_id)})
    issue_dict["audit_trail"] = [
        {
            "action": r.action,
            "officer": r.officer,
            "reason": r.reason,
            "metadata": r.metadata,
            "created_at": r.created_at.isoformat() if r.created_at else None,
        }
        for r in audit_q.fetchall()
    ]

    return issue_dict


@router.post("/{issue_id}/action")
async def authority_action(
    issue_id: UUID,
    payload: AuthorityActionCreate,
    db: AsyncSession = Depends(get_db)
):
    issue = await db.get(CandidateIssue, issue_id)
    if not issue:
        raise HTTPException(404, "Issue not found")

    # Apply action
    if payload.action == "confirm":
        issue.status = "verified"
    elif payload.action == "reject":
        issue.status = "rejected"
    elif payload.action == "edit" and payload.metadata:
        for k, v in payload.metadata.items():
            if hasattr(issue, k) and k not in ("id", "created_at"):
                setattr(issue, k, v)

    issue.updated_at = datetime.utcnow()

    action = AuthorityAction(
        issue_id=issue_id,
        action=payload.action,
        officer=payload.officer,
        reason=payload.reason,
        metadata_=payload.metadata or {},
    )
    db.add(action)
    db.add(issue)

    # Log feedback
    feedback = FeedbackLog(
        issue_id=issue_id,
        predicted_confidence=issue.confidence,
        predicted_signals=issue.evidence,
        authority_action=payload.action,
        authority_reason=payload.reason,
    )
    db.add(feedback)

    await db.commit()
    return {"status": "ok", "issue_status": issue.status}


@router.post("/{issue_id}/merge")
async def merge_issues(
    issue_id: UUID,
    payload: MergeRequest,
    db: AsyncSession = Depends(get_db)
):
    source = await db.get(CandidateIssue, issue_id)
    target = await db.get(CandidateIssue, payload.target_issue_id)
    if not source or not target:
        raise HTTPException(404, "Issue not found")

    # Move all complaint links from source to target
    await db.execute(text("""
        UPDATE issue_complaints SET issue_id = :target
        WHERE issue_id = :source
        ON CONFLICT DO NOTHING
    """), {"target": str(payload.target_issue_id), "source": str(issue_id)})

    # Update target stats
    count_q = await db.execute(text(
        "SELECT COUNT(*) FROM issue_complaints WHERE issue_id = :iid"
    ), {"iid": str(payload.target_issue_id)})
    target.complaint_count = count_q.scalar()
    target.updated_at = datetime.utcnow()
    target.confidence = max(source.confidence, target.confidence)

    # Mark source as merged
    source.status = "merged"
    source.updated_at = datetime.utcnow()

    action = AuthorityAction(
        issue_id=issue_id,
        action="merge",
        officer="authority",
        reason=payload.reason,
        metadata_={"merged_into": str(payload.target_issue_id)},
    )
    db.add(action)
    db.add(source)
    db.add(target)
    await db.commit()
    return {"status": "merged", "target_id": str(payload.target_issue_id)}


@router.get("/{issue_id}/timeline")
async def issue_timeline(issue_id: UUID, db: AsyncSession = Depends(get_db)):
    """Return complaint count per day for timeline visualization."""
    result = await db.execute(text("""
        SELECT DATE(c.created_at) as day, COUNT(*) as count
        FROM complaints c
        JOIN issue_complaints ic ON ic.complaint_id = c.id
        WHERE ic.issue_id = :iid
        GROUP BY DATE(c.created_at)
        ORDER BY day
    """), {"iid": str(issue_id)})
    rows = result.fetchall()
    cumulative = 0
    timeline = []
    for r in rows:
        cumulative += r.count
        timeline.append({
            "date": r.day.isoformat(),
            "daily": r.count,
            "cumulative": cumulative,
        })
    return timeline


def _issue_row_to_dict(r) -> dict:
    return {
        "id": str(r.id),
        "title": r.title,
        "summary": r.summary,
        "category": r.category,
        "department": r.department,
        "confidence": r.confidence,
        "impact_score": r.impact_score,
        "priority": r.priority,
        "location_name": r.location_name,
        "status": r.status,
        "complaint_count": r.complaint_count,
        "temporal_span_days": r.temporal_span_days,
        "radius_meters": r.radius_meters,
        "evidence": r.evidence or {},
        "created_at": r.created_at.isoformat() if r.created_at else None,
        "updated_at": r.updated_at.isoformat() if r.updated_at else None,
        "latitude": r.lat,
        "longitude": r.lon,
    }
