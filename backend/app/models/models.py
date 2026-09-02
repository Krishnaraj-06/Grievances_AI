import uuid
from datetime import datetime

def utcnow():
    return datetime.utcnow()  # naive UTC, no tzinfo
from sqlalchemy import Column, Integer, Float, Text, ARRAY, ForeignKey, UniqueConstraint, TIMESTAMP
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import relationship
from geoalchemy2 import Geography
from pgvector.sqlalchemy import Vector
from app.database import Base


class Department(Base):
    __tablename__ = "departments"
    id = Column(Integer, primary_key=True)
    name = Column(Text, nullable=False, unique=True)
    code = Column(Text, nullable=False, unique=True)
    categories = Column(ARRAY(Text), default=[])


class Complaint(Base):
    __tablename__ = "complaints"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    original_text = Column(Text, nullable=False)
    normalized_text = Column(Text)
    language = Column(Text, default="en")
    category = Column(Text)
    department = Column(Text)
    severity = Column(Integer, default=3)
    location = Column(Geography("POINT", srid=4326))
    location_name = Column(Text)
    entities = Column(JSONB, default=list)
    embedding = Column(Vector(384))
    status = Column(Text, default="pending")
    location_confidence = Column(Text, default="HIGH")
    submitter_name = Column(Text)
    created_at = Column(TIMESTAMP, default=datetime.utcnow)

    issue_links = relationship("IssueComplaint", back_populates="complaint", cascade="all, delete-orphan")


class CandidateIssue(Base):
    __tablename__ = "candidate_issues"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    title = Column(Text, nullable=False)
    summary = Column(Text)
    category = Column(Text)
    department = Column(Text)
    confidence = Column(Float, default=0.0)
    impact_score = Column(Float, default=0.0)
    priority = Column(Text, default="LOW")
    location = Column(Geography("POINT", srid=4326))
    radius_meters = Column(Float, default=300.0)
    location_name = Column(Text)
    status = Column(Text, default="candidate")
    complaint_count = Column(Integer, default=0)
    temporal_span_days = Column(Float, default=0.0)
    evidence = Column(JSONB, default=dict)
    created_at = Column(TIMESTAMP, default=datetime.utcnow)
    updated_at = Column(TIMESTAMP, default=datetime.utcnow)

    complaint_links = relationship("IssueComplaint", back_populates="issue", cascade="all, delete-orphan")
    actions = relationship("AuthorityAction", back_populates="issue", cascade="all, delete-orphan")


class IssueComplaint(Base):
    __tablename__ = "issue_complaints"
    id = Column(Integer, primary_key=True)
    issue_id = Column(UUID(as_uuid=True), ForeignKey("candidate_issues.id", ondelete="CASCADE"))
    complaint_id = Column(UUID(as_uuid=True), ForeignKey("complaints.id", ondelete="CASCADE"))
    relationship_score = Column(Float, default=0.0)
    signal_breakdown = Column(JSONB, default=dict)
    __table_args__ = (UniqueConstraint("issue_id", "complaint_id"),)

    issue = relationship("CandidateIssue", back_populates="complaint_links")
    complaint = relationship("Complaint", back_populates="issue_links")


class AuthorityAction(Base):
    __tablename__ = "authority_actions"
    id = Column(Integer, primary_key=True)
    issue_id = Column(UUID(as_uuid=True), ForeignKey("candidate_issues.id", ondelete="CASCADE"))
    action = Column(Text, nullable=False)
    officer = Column(Text, default="authority")
    reason = Column(Text)
    metadata_ = Column("metadata", JSONB, default=dict)
    created_at = Column(TIMESTAMP, default=datetime.utcnow)

    issue = relationship("CandidateIssue", back_populates="actions")


class FeedbackLog(Base):
    __tablename__ = "feedback_log"
    id = Column(Integer, primary_key=True)
    complaint_id = Column(UUID(as_uuid=True), ForeignKey("complaints.id"))
    issue_id = Column(UUID(as_uuid=True), ForeignKey("candidate_issues.id"))
    predicted_confidence = Column(Float)
    predicted_signals = Column(JSONB)
    authority_action = Column(Text)
    authority_reason = Column(Text)
    created_at = Column(TIMESTAMP, default=datetime.utcnow)
