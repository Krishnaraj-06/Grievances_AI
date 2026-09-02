from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, text
from geoalchemy2.functions import ST_MakePoint, ST_SetSRID
from app.database import get_db
from app.models.models import Complaint
from app.schemas.schemas import ComplaintCreate, ComplaintOut
from app.services.issue_manager import ingest_complaint
from typing import List, Optional
import uuid

router = APIRouter(prefix="/complaints", tags=["complaints"])


@router.post("/", response_model=dict)
async def submit_complaint(payload: ComplaintCreate, db: AsyncSession = Depends(get_db)):
    complaint = Complaint(
        id=uuid.uuid4(),
        original_text=payload.original_text,
        language=payload.language or "en",
        location_name=payload.location_name,
        submitter_name=payload.submitter_name,
        location_confidence="HIGH" if payload.latitude and payload.longitude else "LOW",
    )
    if payload.latitude and payload.longitude:
        complaint.location = f"SRID=4326;POINT({payload.longitude} {payload.latitude})"
        # Store for later use in ingest
        complaint.latitude = payload.latitude  # type: ignore
        complaint.longitude = payload.longitude  # type: ignore

    result = await ingest_complaint(db, complaint)
    return {"complaint_id": str(complaint.id), **result}


@router.get("/", response_model=List[dict])
async def list_complaints(
    limit: int = 100,
    offset: int = 0,
    category: Optional[str] = None,
    db: AsyncSession = Depends(get_db)
):
    base_q = """
        SELECT id, original_text, normalized_text, language, category, department,
               severity, location_name, entities, status, location_confidence, created_at,
               ST_X(location::geometry) as lon, ST_Y(location::geometry) as lat
        FROM complaints
    """
    params: dict = {"lim": limit, "off": offset}
    if category:
        base_q += " WHERE category = :cat"
        params["cat"] = category
    base_q += " ORDER BY created_at DESC LIMIT :lim OFFSET :off"
    result = await db.execute(text(base_q), params)
    rows = result.fetchall()
    return [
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
        }
        for r in rows
    ]


@router.get("/stats")
async def complaint_stats(db: AsyncSession = Depends(get_db)):
    result = await db.execute(text("""
        SELECT
            COUNT(*) as total,
            COUNT(CASE WHEN status = 'linked' THEN 1 END) as linked,
            COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending,
            COUNT(CASE WHEN severity >= 4 THEN 1 END) as high_severity
        FROM complaints
    """))
    row = result.fetchone()
    return {
        "total": row.total,
        "linked": row.linked,
        "pending": row.pending,
        "high_severity": row.high_severity,
    }
