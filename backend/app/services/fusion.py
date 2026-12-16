"""
Multi-Signal Civic Issue Fusion Engine.

Combines: semantic + spatial + temporal + category + entity signals
to determine if complaints describe the same underlying civic problem.

Weights are configurable. No signal alone is decisive.
"""
from __future__ import annotations
import math
import logging
from datetime import datetime, timezone
from typing import List, Optional
from dataclasses import dataclass, field
from app.config import get_settings
from app.services.embedding import cosine_similarity

logger = logging.getLogger(__name__)
settings = get_settings()


@dataclass
class ComplaintSignal:
    id: str
    embedding: Optional[List[float]]
    latitude: Optional[float]
    longitude: Optional[float]
    category: str
    department: str
    severity: int
    entities: List[dict]
    created_at: datetime


@dataclass
class FusionResult:
    relationship_score: float
    semantic_score: float
    spatial_score: float
    category_score: float
    temporal_score: float
    entity_score: float
    spatial_distance_m: Optional[float]
    warnings: List[str] = field(default_factory=list)
    level: str = "unrelated"  # unrelated | related | semantic_duplicate | exact_duplicate | candidate_issue


def spatial_score(lat1: Optional[float], lon1: Optional[float],
                  lat2: Optional[float], lon2: Optional[float]) -> tuple[float, Optional[float]]:
    """Continuous spatial score. Returns (score 0-1, distance_meters)."""
    if lat1 is None or lon1 is None or lat2 is None or lon2 is None:
        return 0.3, None  # neutral when location unknown

    # Haversine
    R = 6371000
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlam = math.radians(lon2 - lon1)
    a = math.sin(dphi/2)**2 + math.cos(phi1)*math.cos(phi2)*math.sin(dlam/2)**2
    dist = 2 * R * math.asin(math.sqrt(a))

    max_m = settings.SPATIAL_MAX_METERS
    if dist <= 100:
        score = 1.0
    elif dist <= 300:
        score = 0.85
    elif dist <= 750:
        score = 0.60
    elif dist <= max_m:
        score = max(0.0, 0.40 * (1 - (dist - 750) / (max_m - 750)))
    else:
        score = 0.0

    return score, dist


def category_score(cat1: str, dept1: str, cat2: str, dept2: str) -> float:
    """Category compatibility score."""
    if dept1 == dept2:
        if cat1 == cat2:
            return 1.0
        return 0.75
    # Cross-department partial credit
    related_pairs = {
        frozenset(["Roads & Infrastructure", "Public Safety"]): 0.4,
        frozenset(["Sanitation & Waste", "Water Supply"]): 0.35,
        frozenset(["Electricity & Lighting", "Public Safety"]): 0.45,
    }
    pair = frozenset([dept1, dept2])
    return related_pairs.get(pair, 0.1)


def temporal_score(t1: datetime, t2: datetime) -> float:
    """Temporal relevance score based on recency and proximity."""
    if t1.tzinfo is not None:
        t1 = t1.replace(tzinfo=None)
    if t2.tzinfo is not None:
        t2 = t2.replace(tzinfo=None)

    diff_hours = abs((t1 - t2).total_seconds()) / 3600

    if diff_hours <= 6:
        return 1.0
    elif diff_hours <= 24:
        return 0.90
    elif diff_hours <= 72:
        return 0.75
    elif diff_hours <= 168:  # 1 week
        return 0.55
    elif diff_hours <= 720:  # 1 month
        return 0.35
    else:
        return 0.15


def entity_score(entities1: List[dict], entities2: List[dict]) -> float:
    """Shared entity overlap score."""
    if not entities1 or not entities2:
        return 0.3  # neutral

    vals1 = {e.get("value", "").lower() for e in entities1 if e.get("value")}
    vals2 = {e.get("value", "").lower() for e in entities2 if e.get("value")}

    if not vals1 or not vals2:
        return 0.3

    intersection = vals1 & vals2
    union = vals1 | vals2
    jaccard = len(intersection) / len(union)

    # Partial string match bonus
    partial = 0.0
    for v1 in vals1:
        for v2 in vals2:
            if v1 in v2 or v2 in v1:
                partial = max(partial, 0.5)

    return min(1.0, jaccard + partial * 0.3)


def compute_fusion(c1: ComplaintSignal, c2: ComplaintSignal) -> FusionResult:
    """Compute multi-signal fusion score between two complaints."""
    w = settings

    # Semantic
    sem = 0.3  # neutral fallback
    if c1.embedding and c2.embedding:
        sem = max(0.0, cosine_similarity(c1.embedding, c2.embedding))

    # Spatial
    spat, dist_m = spatial_score(c1.latitude, c1.longitude, c2.latitude, c2.longitude)

    # Category
    cat = category_score(c1.category, c1.department, c2.category, c2.department)

    # Temporal
    temp = temporal_score(c1.created_at, c2.created_at)

    # Entity
    ent = entity_score(c1.entities or [], c2.entities or [])

    # Weighted fusion
    total = (
        w.WEIGHT_SEMANTIC * sem
        + w.WEIGHT_SPATIAL * spat
        + w.WEIGHT_CATEGORY * cat
        + w.WEIGHT_TEMPORAL * temp
        + w.WEIGHT_ENTITY * ent
    )

    warnings = []
    if dist_m is not None and dist_m > 750:
        warnings.append(f"Spatial distance is {dist_m:.0f}m — weak spatial evidence")
    if cat < 0.3:
        warnings.append("Category mismatch — different departments")
    if sem < 0.4:
        warnings.append("Low semantic similarity")

    # Determine relationship level
    if sem >= 0.95 and spat >= 0.85:
        level = "exact_duplicate"
    elif total >= settings.FUSION_THRESHOLD and sem >= 0.65:
        level = "semantic_duplicate"
    elif total >= settings.FUSION_THRESHOLD:
        level = "candidate_issue"
    elif total >= 0.35:
        level = "related"
    else:
        level = "unrelated"

    return FusionResult(
        relationship_score=round(total, 4),
        semantic_score=round(sem, 4),
        spatial_score=round(spat, 4),
        category_score=round(cat, 4),
        temporal_score=round(temp, 4),
        entity_score=round(ent, 4),
        spatial_distance_m=round(dist_m, 1) if dist_m is not None else None,
        warnings=warnings,
        level=level,
    )


def compute_impact_score(
    severity: float,
    complaint_count: int,
    temporal_span_days: float,
    radius_meters: float,
    has_vulnerable_location: bool = False,
) -> tuple[float, str]:
    """
    Compute normalized impact score 0-100 and priority label.
    Factors: severity, volume, recurrence, persistence, exposure, vulnerability.

    Critical override rules (immediate escalation):
    - severity=5 (injury/death/fire/accident) → always CRITICAL regardless of volume
    - severity=4 + any complaints → HIGH minimum
    """
    # ── Immediate override for life-threatening complaints ─────────────────
    if severity >= 5:
        # Score starts at 85 minimum for severity-5 complaints
        # Scale up with volume and time
        vol_boost = min(15.0, complaint_count * 1.5)
        time_boost = min(10.0, temporal_span_days * 0.7)
        score = round(min(100.0, 85.0 + vol_boost + time_boost), 1)
        return score, "CRITICAL"

    if severity >= 4:
        # Minimum HIGH for dangerous complaints
        sev_norm = (severity - 1) / 4
        vol_norm = min(1.0, complaint_count / 20)
        recur_norm = min(1.0, temporal_span_days / 14)
        exposure_norm = min(1.0, radius_meters / 1000)
        vuln_bonus = 0.15 if has_vulnerable_location else 0.0
        raw = (0.30 * sev_norm + 0.25 * vol_norm + 0.20 * recur_norm
               + 0.15 * exposure_norm + 0.10 * vuln_bonus)
        score = round(min(100.0, raw * 100 + vuln_bonus * 100 * 0.5), 1)
        # Enforce minimum HIGH
        score = max(score, 61.0)
        if score >= 81:
            priority = "CRITICAL"
        else:
            priority = "HIGH"
        return score, priority

    # ── Standard scoring for severity 1-3 ─────────────────────────────────
    sev_norm = (severity - 1) / 4
    vol_norm = min(1.0, complaint_count / 20)
    recur_norm = min(1.0, temporal_span_days / 14)
    exposure_norm = min(1.0, radius_meters / 1000)
    vuln_bonus = 0.15 if has_vulnerable_location else 0.0

    raw = (
        0.30 * sev_norm
        + 0.25 * vol_norm
        + 0.20 * recur_norm
        + 0.15 * exposure_norm
        + 0.10 * vuln_bonus
    )
    score = round(min(100.0, raw * 100 + vuln_bonus * 100 * 0.5), 1)

    if score >= 81:
        priority = "CRITICAL"
    elif score >= 61:
        priority = "HIGH"
    elif score >= 31:
        priority = "MEDIUM"
    else:
        priority = "LOW"

    return score, priority
