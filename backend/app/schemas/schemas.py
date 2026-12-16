from pydantic import BaseModel, Field
from typing import Optional, List, Any
from datetime import datetime
from uuid import UUID


class ComplaintCreate(BaseModel):
    original_text: str = Field(..., min_length=5, max_length=5000)
    location_name: Optional[str] = Field(None, max_length=255)
    latitude: Optional[float] = Field(None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(None, ge=-180.0, le=180.0)
    submitter_name: Optional[str] = Field(None, max_length=150)
    language: Optional[str] = Field(None, max_length=16)


class ComplaintOut(BaseModel):
    id: UUID
    original_text: str
    normalized_text: Optional[str]
    language: str
    category: Optional[str]
    department: Optional[str]
    severity: int
    location_name: Optional[str]
    entities: List[Any]
    status: str
    location_confidence: str
    created_at: datetime
    latitude: Optional[float] = None
    longitude: Optional[float] = None

    class Config:
        from_attributes = True


class SignalBreakdown(BaseModel):
    semantic: float
    spatial: float
    category: float
    temporal: float
    entity: float
    total: float


class IssueOut(BaseModel):
    id: UUID
    title: str
    summary: Optional[str]
    category: Optional[str]
    department: Optional[str]
    confidence: float
    impact_score: float
    priority: str
    location_name: Optional[str]
    status: str
    complaint_count: int
    temporal_span_days: float
    radius_meters: float
    evidence: dict
    created_at: datetime
    updated_at: datetime
    latitude: Optional[float] = None
    longitude: Optional[float] = None

    class Config:
        from_attributes = True


class IssueDetail(IssueOut):
    complaints: List[ComplaintOut] = []
    signal_breakdowns: List[dict] = []
    audit_trail: List[dict] = []


class AuthorityActionCreate(BaseModel):
    action: str = Field(..., pattern="^(confirm|reject|merge|split|edit|note)$")
    officer: str = "authority"
    reason: Optional[str] = None
    metadata: Optional[dict] = {}


class MergeRequest(BaseModel):
    target_issue_id: UUID
    reason: Optional[str] = None


class EvaluationResult(BaseModel):
    method: str
    precision: float
    recall: float
    f1: float
    false_merge_rate: float
    false_split_rate: float
    details: List[dict] = []
