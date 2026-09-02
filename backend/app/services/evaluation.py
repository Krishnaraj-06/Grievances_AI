"""
Baseline evaluation: compares 3 approaches on seeded test pairs.
- Keyword matching
- Embedding-only similarity
- Multi-signal fusion (our approach)

Metrics: precision, recall, F1, false_merge_rate, false_split_rate
"""
from __future__ import annotations
import logging
from typing import List, Tuple
from app.services.fusion import compute_fusion, ComplaintSignal
from app.services.embedding import cosine_similarity
from datetime import datetime, timezone

logger = logging.getLogger(__name__)

# Ground truth pairs: (complaint_a_idx, complaint_b_idx, should_merge: bool, reason)
# These map to the seeded test complaints by index
GROUND_TRUTH_PAIRS: List[Tuple[int, int, bool, str]] = [
    (0, 1, True,  "Same pothole, different wording"),
    (0, 2, False, "Same wording, different location (Station A vs B)"),
    (3, 4, False, "Same location, different issue (garbage vs streetlight)"),
    (5, 6, True,  "Multilingual same issue (Hindi + English)"),
    (7, 8, True,  "Recurring pothole over multiple days"),
    (9, 10, False, "Noise: similar words, different real problem"),
    (11, 12, True,  "Waterlogging after rain — temporal cluster"),
    (0, 3, False, "Different category entirely"),
]

KEYWORD_THRESHOLD = 0.4
EMBEDDING_THRESHOLD = 0.70
FUSION_THRESHOLD = 0.55


def keyword_similarity(t1: str, t2: str) -> float:
    """Simple Jaccard on word tokens."""
    s1 = set(t1.lower().split())
    s2 = set(t2.lower().split())
    if not s1 or not s2:
        return 0.0
    return len(s1 & s2) / len(s1 | s2)


def evaluate(test_complaints: list) -> dict:
    """
    test_complaints: list of dicts with keys matching ComplaintSignal fields + 'text'
    Returns evaluation results for all 3 methods.
    """
    results = {}

    for method in ["keyword", "embedding", "fusion"]:
        tp = fp = fn = tn = 0
        details = []

        for (i, j, should_merge, reason) in GROUND_TRUTH_PAIRS:
            if i >= len(test_complaints) or j >= len(test_complaints):
                continue

            ca = test_complaints[i]
            cb = test_complaints[j]

            if method == "keyword":
                score = keyword_similarity(ca["text"], cb["text"])
                predicted = score >= KEYWORD_THRESHOLD

            elif method == "embedding":
                if ca.get("embedding") and cb.get("embedding"):
                    score = cosine_similarity(ca["embedding"], cb["embedding"])
                else:
                    score = keyword_similarity(ca["text"], cb["text"])
                predicted = score >= EMBEDDING_THRESHOLD

            else:  # fusion
                sig_a = ComplaintSignal(
                    id=str(i),
                    embedding=ca.get("embedding"),
                    latitude=ca.get("latitude"),
                    longitude=ca.get("longitude"),
                    category=ca.get("category", "general"),
                    department=ca.get("department", "General"),
                    severity=ca.get("severity", 3),
                    entities=ca.get("entities", []),
                    created_at=ca.get("created_at", datetime.now(timezone.utc)),
                )
                sig_b = ComplaintSignal(
                    id=str(j),
                    embedding=cb.get("embedding"),
                    latitude=cb.get("latitude"),
                    longitude=cb.get("longitude"),
                    category=cb.get("category", "general"),
                    department=cb.get("department", "General"),
                    severity=cb.get("severity", 3),
                    entities=cb.get("entities", []),
                    created_at=cb.get("created_at", datetime.now(timezone.utc)),
                )
                fusion = compute_fusion(sig_a, sig_b)
                score = fusion.relationship_score
                predicted = score >= FUSION_THRESHOLD

            if predicted and should_merge:
                tp += 1
            elif predicted and not should_merge:
                fp += 1
            elif not predicted and should_merge:
                fn += 1
            else:
                tn += 1

            details.append({
                "pair": f"C{i} vs C{j}",
                "reason": reason,
                "should_merge": should_merge,
                "predicted_merge": predicted,
                "score": round(score, 3),
                "correct": predicted == should_merge,
            })

        total = tp + fp + fn + tn
        precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1 = 2 * precision * recall / (precision + recall) if (precision + recall) > 0 else 0.0
        false_merge_rate = fp / (fp + tn) if (fp + tn) > 0 else 0.0
        false_split_rate = fn / (fn + tp) if (fn + tp) > 0 else 0.0

        results[method] = {
            "method": method,
            "precision": round(precision, 3),
            "recall": round(recall, 3),
            "f1": round(f1, 3),
            "false_merge_rate": round(false_merge_rate, 3),
            "false_split_rate": round(false_split_rate, 3),
            "tp": tp, "fp": fp, "fn": fn, "tn": tn,
            "details": details,
        }

    return results
