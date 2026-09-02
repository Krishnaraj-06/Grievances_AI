"""
NLP service: language detection, normalization, entity extraction, classification.
Uses LLM when available; falls back to keyword heuristics.
"""
from __future__ import annotations
import re
import json
import logging
from typing import Optional
from langdetect import detect, LangDetectException
from app.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

# Keywords that immediately force severity=5 AND override department
# Format: keyword → (category, department)
CRITICAL_OVERRIDE_KEYWORDS = {
    # Fire & Emergency
    "fire":            ("fire emergency", "Fire & Emergency"),
    "aag":             ("fire emergency", "Fire & Emergency"),
    "jalana":          ("fire emergency", "Fire & Emergency"),
    "jal raha":        ("fire emergency", "Fire & Emergency"),
    "blaze":           ("fire emergency", "Fire & Emergency"),
    "smoke":           ("fire emergency", "Fire & Emergency"),
    "dhuan":           ("fire emergency", "Fire & Emergency"),
    "burning":         ("fire emergency", "Fire & Emergency"),
    "arson":           ("fire emergency", "Fire & Emergency"),
    # Death / injury
    "death":           ("public safety emergency", "Public Safety"),
    "died":            ("public safety emergency", "Public Safety"),
    "dead body":       ("public safety emergency", "Public Safety"),
    "laash":           ("public safety emergency", "Public Safety"),
    "murder":          ("public safety emergency", "Public Safety"),
    "hatyaa":          ("public safety emergency", "Public Safety"),
    "injury":          ("accident & injury", "Public Safety"),
    "injured":         ("accident & injury", "Public Safety"),
    "chot lagi":       ("accident & injury", "Public Safety"),
    "ghayil":          ("accident & injury", "Public Safety"),
    "bleeding":        ("accident & injury", "Public Safety"),
    "khoon":           ("accident & injury", "Public Safety"),
    "fracture":        ("accident & injury", "Public Safety"),
    "hospital":        ("medical emergency", "Public Safety"),
    "ambulance":       ("medical emergency", "Public Safety"),
    # Accidents / tragedy
    "accident":        ("road accident", "Public Safety"),
    "durghatna":       ("road accident", "Public Safety"),
    "crash":           ("road accident", "Public Safety"),
    "collision":       ("road accident", "Public Safety"),
    "tragedy":         ("tragedy", "Public Safety"),
    "disaster":        ("disaster", "Public Safety"),
    "aapda":           ("disaster", "Public Safety"),
    # Electrical life-threat
    "electric shock":  ("electrical hazard", "Electricity & Lighting"),
    "electrocution":   ("electrical hazard", "Electricity & Lighting"),
    "exposed wire":    ("electrical hazard", "Electricity & Lighting"),
    "live wire":       ("electrical hazard", "Electricity & Lighting"),
    "nanga taar":      ("electrical hazard", "Electricity & Lighting"),
    # Child safety
    "child":           ("child safety", "Public Safety"),
    "bacha":           ("child safety", "Public Safety"),
    "bachcha":         ("child safety", "Public Safety"),
    "children":        ("child safety", "Public Safety"),
}

CATEGORY_KEYWORDS = {
    "pothole":        ("road damage", "Roads & Infrastructure"),
    "road":           ("road damage", "Roads & Infrastructure"),
    "sadak":          ("road damage", "Roads & Infrastructure"),
    "gaddha":         ("road damage", "Roads & Infrastructure"),
    "garbage":        ("waste management", "Sanitation & Waste"),
    "kachra":         ("waste management", "Sanitation & Waste"),
    "waste":          ("waste management", "Sanitation & Waste"),
    "sewage":         ("drainage", "Sanitation & Waste"),
    "drain":          ("drainage", "Sanitation & Waste"),
    "naali":          ("drainage", "Sanitation & Waste"),
    "streetlight":    ("street lighting", "Electricity & Lighting"),
    "light":          ("street lighting", "Electricity & Lighting"),
    "bijli":          ("electricity", "Electricity & Lighting"),
    "wiring":         ("electrical hazard", "Electricity & Lighting"),
    "wire":           ("electrical hazard", "Electricity & Lighting"),
    "water":          ("water supply", "Water Supply"),
    "paani":          ("water supply", "Water Supply"),
    "pipe":           ("water supply", "Water Supply"),
    "flood":          ("waterlogging", "Water Supply"),
    "waterlog":       ("waterlogging", "Water Supply"),
    "park":           ("parks", "Parks & Recreation"),
    "tree":           ("parks", "Parks & Recreation"),
    "bus":            ("transport", "Transport"),
    "traffic":        ("transport", "Transport"),
    "signal":         ("traffic signal", "Transport"),
    "safety":         ("public safety", "Public Safety"),
    "hazard":         ("public safety", "Public Safety"),
}

SEVERITY_KEYWORDS = {
    5: ["school", "hospital", "child", "bacha", "electric shock", "fire", "accident",
        "injury", "death", "exposed wire", "live wire", "aag", "durghatna", "ghayil",
        "bleeding", "tragedy", "disaster", "murder", "electrocution"],
    4: ["dangerous", "खतरनाक", "unsafe", "hazard", "broken", "major", "serious", "urgent",
        "smoke", "burning", "crash", "collision", "fracture"],
    3: ["pothole", "garbage", "waste", "sewage", "flood", "waterlog"],
    2: ["minor", "small", "light", "streetlight", "park"],
    1: ["suggestion", "request", "feedback"],
}


def check_critical_override(text: str) -> tuple[bool, str, str]:
    """
    Check if the complaint contains life-threatening keywords.
    Returns (is_critical, category, department).
    Checks multi-word phrases first, then single words.
    """
    lower = text.lower()
    # Check multi-word phrases first (longer matches take priority)
    multi_word = {k: v for k, v in CRITICAL_OVERRIDE_KEYWORDS.items() if " " in k}
    single_word = {k: v for k, v in CRITICAL_OVERRIDE_KEYWORDS.items() if " " not in k}

    for kw, (cat, dept) in multi_word.items():
        if kw in lower:
            return True, cat, dept
    for kw, (cat, dept) in single_word.items():
        if kw in lower:
            return True, cat, dept
    return False, "", ""

LOCATION_PATTERNS = [
    r'\bnear\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)',
    r'\b(?:at|in|on|outside|beside)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)',
    r'([A-Z][a-z]+\s+(?:Road|Street|Nagar|Colony|Market|Station|Chowk|Gate|Park|School|Hospital))',
]


def detect_language(text: str) -> str:
    try:
        lang = detect(text)
        # Hinglish detection heuristic
        hindi_chars = len(re.findall(r'[\u0900-\u097F]', text))
        latin_chars = len(re.findall(r'[a-zA-Z]', text))
        if hindi_chars > 0 and latin_chars > 0:
            return "hinglish"
        return lang
    except LangDetectException:
        return "en"


def keyword_classify(text: str) -> tuple[str, str]:
    lower = text.lower()
    for kw, (cat, dept) in CATEGORY_KEYWORDS.items():
        if kw in lower:
            return cat, dept
    return "general complaint", "General Administration"


def keyword_severity(text: str) -> int:
    lower = text.lower()
    for sev in sorted(SEVERITY_KEYWORDS.keys(), reverse=True):
        for kw in SEVERITY_KEYWORDS[sev]:
            if kw in lower:
                return sev
    return 3


def extract_entities_keyword(text: str) -> list:
    entities = []
    for pattern in LOCATION_PATTERNS:
        matches = re.findall(pattern, text)
        for m in matches:
            entities.append({"type": "location", "value": m.strip()})
    return entities


async def extract_with_llm(text: str) -> Optional[dict]:
    if not settings.OPENAI_API_KEY:
        return None
    try:
        import openai
        client = openai.AsyncOpenAI(api_key=settings.OPENAI_API_KEY)
        prompt = f"""Analyze this citizen complaint and return JSON only.

Complaint: "{text}"

Return exactly this JSON structure:
{{
  "normalized_text": "clean English summary preserving meaning",
  "category": "one of: road damage, waste management, drainage, street lighting, electrical hazard, water supply, waterlogging, public safety, parks, transport, general complaint",
  "department": "one of: Roads & Infrastructure, Sanitation & Waste, Electricity & Lighting, Water Supply, Public Safety, Parks & Recreation, Transport, General Administration",
  "severity": <integer 1-5 where 5=life threatening near school/hospital, 4=dangerous, 3=moderate, 2=minor, 1=suggestion>,
  "entities": [
    {{"type": "location", "value": "extracted location name"}},
    {{"type": "landmark", "value": "nearby landmark"}}
  ],
  "severity_reason": "brief reason for severity score"
}}"""
        resp = await client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[{"role": "user", "content": prompt}],
            temperature=0,
            response_format={"type": "json_object"},
        )
        return json.loads(resp.choices[0].message.content)
    except Exception as e:
        logger.warning(f"LLM extraction failed: {e}")
        return None


async def process_complaint_text(text: str, hint_language: Optional[str] = None) -> dict:
    """Full NLP pipeline for a complaint. Returns enriched fields."""
    language = hint_language or detect_language(text)

    # ── CRITICAL OVERRIDE (keyword-based, no LLM needed) ──────────────────
    # If complaint mentions injury/death/fire/accident etc → force severity=5
    # and set correct department directly, regardless of LLM result.
    is_critical, critical_cat, critical_dept = check_critical_override(text)

    llm_result = await extract_with_llm(text)

    if llm_result:
        result = {
            "language": language,
            "normalized_text": llm_result.get("normalized_text", text),
            "category": llm_result.get("category", "general complaint"),
            "department": llm_result.get("department", "General Administration"),
            "severity": int(llm_result.get("severity", 3)),
            "entities": llm_result.get("entities", []),
        }
        # Override LLM if critical keywords found
        if is_critical:
            result["severity"] = 5
            result["category"] = critical_cat
            result["department"] = critical_dept
        return result

    # Keyword fallback
    if is_critical:
        return {
            "language": language,
            "normalized_text": text,
            "category": critical_cat,
            "department": critical_dept,
            "severity": 5,
            "entities": extract_entities_keyword(text),
        }

    category, department = keyword_classify(text)
    return {
        "language": language,
        "normalized_text": text,
        "category": category,
        "department": department,
        "severity": keyword_severity(text),
        "entities": extract_entities_keyword(text),
    }
