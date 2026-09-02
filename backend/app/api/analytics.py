from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import text
from app.database import get_db
from app.services.evaluation import evaluate

router = APIRouter(prefix="/analytics", tags=["analytics"])


@router.get("/dashboard")
async def dashboard_stats(db: AsyncSession = Depends(get_db)):
    complaints = await db.execute(text("""
        SELECT COUNT(*) as total,
               COUNT(CASE WHEN status='linked' THEN 1 END) as linked,
               COUNT(CASE WHEN severity >= 4 THEN 1 END) as high_severity
        FROM complaints
    """))
    c = complaints.fetchone()

    issues = await db.execute(text("""
        SELECT COUNT(*) as total,
               COUNT(CASE WHEN priority='CRITICAL' THEN 1 END) as critical,
               COUNT(CASE WHEN status='candidate' THEN 1 END) as pending_validation,
               COUNT(CASE WHEN status='verified' THEN 1 END) as verified
        FROM candidate_issues
    """))
    i = issues.fetchone()

    dept_dist = await db.execute(text("""
        SELECT department, COUNT(*) as count
        FROM candidate_issues
        GROUP BY department ORDER BY count DESC LIMIT 7
    """))

    priority_dist = await db.execute(text("""
        SELECT priority, COUNT(*) as count
        FROM candidate_issues GROUP BY priority
    """))

    # Complaint trend last 7 days
    trend = await db.execute(text("""
        SELECT DATE(created_at) as day, COUNT(*) as count
        FROM complaints
        WHERE created_at >= NOW() - INTERVAL '7 days'
        GROUP BY DATE(created_at) ORDER BY day
    """))

    return {
        "complaints": {
            "total": c.total,
            "linked": c.linked,
            "pending": c.total - c.linked,
            "high_severity": c.high_severity,
        },
        "issues": {
            "total": i.total,
            "critical": i.critical,
            "pending_validation": i.pending_validation,
            "verified": i.verified,
        },
        "department_distribution": [
            {"department": r.department, "count": r.count}
            for r in dept_dist.fetchall()
        ],
        "priority_distribution": [
            {"priority": r.priority, "count": r.count}
            for r in priority_dist.fetchall()
        ],
        "complaint_trend": [
            {"date": r.day.isoformat(), "count": r.count}
            for r in trend.fetchall()
        ],
    }


@router.get("/hotspots")
async def hotspots(db: AsyncSession = Depends(get_db)):
    """Return top issue clusters for map heatmap."""
    result = await db.execute(text("""
        SELECT id, title, priority, complaint_count, impact_score,
               ST_X(location::geometry) as lon, ST_Y(location::geometry) as lat,
               radius_meters, status
        FROM candidate_issues
        WHERE location IS NOT NULL
        ORDER BY impact_score DESC
        LIMIT 50
    """))
    return [
        {
            "id": str(r.id),
            "title": r.title,
            "priority": r.priority,
            "complaint_count": r.complaint_count,
            "impact_score": r.impact_score,
            "latitude": r.lat,
            "longitude": r.lon,
            "radius_meters": r.radius_meters,
            "status": r.status,
        }
        for r in result.fetchall()
    ]


@router.get("/evaluate")
async def run_evaluation(db: AsyncSession = Depends(get_db)):
    """Run baseline evaluation on seeded test data."""
    from app.services.embedding import get_embedding
    from datetime import datetime, timezone, timedelta

    # Fetch first 13 seeded complaints for evaluation
    result = await db.execute(text("""
        SELECT id, original_text, normalized_text, category, department, severity,
               entities, created_at,
               ST_X(location::geometry) as lon, ST_Y(location::geometry) as lat,
               embedding
        FROM complaints ORDER BY created_at ASC LIMIT 13
    """))
    rows = result.fetchall()

    test_complaints = []
    for r in rows:
        emb = list(r.embedding) if r.embedding is not None else None
        test_complaints.append({
            "text": r.original_text,
            "embedding": emb,
            "latitude": r.lat,
            "longitude": r.lon,
            "category": r.category or "general",
            "department": r.department or "General",
            "severity": r.severity or 3,
            "entities": r.entities or [],
            "created_at": r.created_at or datetime.now(timezone.utc),
        })

    if len(test_complaints) < 13:
        return {"error": "Not enough seeded data. Run seed script first."}

    results = evaluate(test_complaints)
    return results
