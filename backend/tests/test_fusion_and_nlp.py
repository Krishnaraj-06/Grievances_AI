from datetime import datetime

from app.services.embedding import cosine_similarity
from app.services.fusion import (
    ComplaintSignal,
    category_score,
    compute_fusion,
    compute_impact_score,
    spatial_score,
    temporal_score,
)
from app.services.nlp import (
    check_critical_override,
    keyword_classify,
    process_complaint_text,
)


def test_cosine_similarity_handles_normal_and_edge_cases():
    assert round(cosine_similarity([1.0, 0.0], [1.0, 0.0]), 6) == 1.0
    assert cosine_similarity([1.0, 0.0], [0.0, 1.0]) == 0.0
    assert cosine_similarity([], []) == 0.0
    assert cosine_similarity([1.0], [1.0, 2.0]) == 0.0


def test_spatial_score_zero_distance_and_far_decay():
    same_score, same_dist = spatial_score(28.6328, 77.2197, 28.6328, 77.2197)
    assert same_score == 1.0
    assert same_dist == 0.0

    far_score, far_dist = spatial_score(28.6328, 77.2197, 28.7000, 77.2197)
    assert far_score == 0.0
    assert far_dist > 1500.0


def test_compute_fusion_exact_duplicate_vs_spatial_conflict():
    now = datetime(2026, 12, 1, 10, 0, 0)
    emb = [0.5, 0.5, 0.5, 0.5]
    c1 = ComplaintSignal(
        id="c1",
        embedding=emb,
        latitude=28.6328,
        longitude=77.2197,
        category="road damage",
        department="Roads & Infrastructure",
        severity=3,
        entities=[{"type": "location", "value": "Rajiv Chowk"}],
        created_at=now,
    )
    c2_same = ComplaintSignal(
        id="c2",
        embedding=emb,
        latitude=28.6328,
        longitude=77.2197,
        category="road damage",
        department="Roads & Infrastructure",
        severity=3,
        entities=[{"type": "location", "value": "Rajiv Chowk"}],
        created_at=now,
    )
    res_same = compute_fusion(c1, c2_same)
    assert res_same.level == "exact_duplicate"
    assert res_same.spatial_distance_m == 0.0

    c3_far_diff_cat = ComplaintSignal(
        id="c3",
        embedding=emb,
        latitude=28.7500,
        longitude=77.2197,
        category="street lighting",
        department="Electricity & Lighting",
        severity=2,
        entities=[],
        created_at=now,
    )
    res_diff = compute_fusion(c1, c3_far_diff_cat)
    assert res_diff.relationship_score < res_same.relationship_score
    assert len(res_diff.warnings) >= 2


def test_impact_score_critical_override_and_standard_priority():
    score_crit, prio_crit = compute_impact_score(severity=5, complaint_count=1, temporal_span_days=0.5, radius_meters=50)
    assert prio_crit == "CRITICAL"
    assert score_crit >= 85.0

    score_low, prio_low = compute_impact_score(severity=1, complaint_count=1, temporal_span_days=0.0, radius_meters=10)
    assert prio_low == "LOW"
    assert score_low < 31.0


async def test_nlp_critical_override_and_offline_fallback(monkeypatch):
    is_crit, cat, dept = check_critical_override("Exposed live wire near school gate")
    assert is_crit is True
    assert dept == "Electricity & Lighting"

    cat_kw, dept_kw = keyword_classify("Huge pothole on main road")
    assert cat_kw == "road damage"
    assert dept_kw == "Roads & Infrastructure"

    # Force offline fallback
    from app.services import nlp as nlp_mod
    monkeypatch.setattr(nlp_mod.settings, "OPENAI_API_KEY", "")
    enriched = await process_complaint_text("Garbage overflowing near Market", hint_language="en")
    assert enriched["category"] == "waste management"
    assert enriched["department"] == "Sanitation & Waste"
