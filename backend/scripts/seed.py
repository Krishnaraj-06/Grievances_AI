"""
Seed script: inserts realistic demo complaints covering all adversarial cases.
Run inside Docker: docker exec civicpulse_backend python -m scripts.seed
"""
import asyncio
import sys
import os
sys.path.insert(0, "/app")

from datetime import datetime, timedelta
from app.database import AsyncSessionLocal
from app.models.models import Complaint
from app.services.issue_manager import ingest_complaint
import uuid

BASE_LAT = 18.5204  # Pune, Maharashtra
BASE_LON = 73.8567
now = datetime.utcnow()  # naive UTC

def c(dlat=0.0, dlon=0.0):
    return BASE_LAT + dlat, BASE_LON + dlon

SEED_COMPLAINTS = [
    # CASE A: Same issue, different wording → should merge
    {"text": "Massive pothole outside Pune Station. My bike almost fell.", "coords": c(0.0, 0.0), "loc": "Pune Station", "days": 6},
    {"text": "Road near Pune Station is completely damaged. Deep crater causing accidents.", "coords": c(0.0005, 0.0003), "loc": "Pune Station", "days": 5},
    # CASE B: Same wording, different location → must NOT merge
    {"text": "Pothole near Station Road causing accidents. Very dangerous for vehicles.", "coords": c(0.05, 0.05), "loc": "Station Road, Kothrud", "days": 4},
    # CASE C: Same location, different issue → must NOT merge
    {"text": "Garbage accumulating near Shivajinagar market for 3 days. Terrible smell.", "coords": c(0.001, 0.001), "loc": "Shivajinagar Market", "days": 3},
    {"text": "Streetlight broken near Shivajinagar. Very dark at night, unsafe for women.", "coords": c(0.001, 0.0012), "loc": "Shivajinagar", "days": 3},
    # CASE D: Multilingual same issue
    {"text": "पुणे स्टेशन के पास सड़क में बहुत बड़ा गड्ढा है। बाइक वाले गिर रहे हैं।", "coords": c(0.0003, 0.0002), "loc": "Pune Station", "days": 4},
    {"text": "Pune Station ke paas road mein bahut bada gaddha hai yaar. Koi nahi dekh raha.", "coords": c(0.0004, 0.0001), "loc": "Pune Station", "days": 3},
    # CASE E: Recurring issue over multiple days
    {"text": "Pothole on FC Road still not fixed. Reported last week too.", "coords": c(0.008, 0.003), "loc": "FC Road, Shivajinagar", "days": 8},
    {"text": "FC Road pothole getting bigger. Now a serious hazard for vehicles.", "coords": c(0.0082, 0.0031), "loc": "FC Road", "days": 2},
    # CASE F: Different severity
    {"text": "Streetlight not working on JM Road. Please fix when possible.", "coords": c(0.012, 0.005), "loc": "JM Road, Pune", "days": 1},
    {"text": "Exposed electrical wiring hanging near Baner School gate. Children at serious risk!", "coords": c(0.025, 0.015), "loc": "Baner School, Pune", "days": 0},
    # CASE G: Noise / irrelevant similarity
    {"text": "Water supply disrupted in Koregaon Park area since morning.", "coords": c(0.002, 0.002), "loc": "Koregaon Park", "days": 1},
    {"text": "Waterlogging on Hadapsar Road after heavy rain. Traffic completely blocked.", "coords": c(0.018, 0.010), "loc": "Hadapsar Road", "days": 0},
    # Hero demo: more Pune Station pothole complaints
    {"text": "The road surface near Pune Station has completely broken down. Multiple vehicles damaged.", "coords": c(0.0006, 0.0004), "loc": "Pune Station", "days": 5},
    {"text": "पुणे स्टेशन के पास सड़क टूटी हुई है। कई दिनों से कोई मरम्मत नहीं।", "coords": c(0.0007, 0.0002), "loc": "Pune Station", "days": 4},
    {"text": "Deep crater on road outside Pune Station. Ambulance got stuck yesterday.", "coords": c(0.0002, 0.0005), "loc": "Pune Station", "days": 3},
    {"text": "Road damage near station causing daily traffic jams. Urgent repair needed.", "coords": c(0.0008, 0.0003), "loc": "Pune Station", "days": 2},
    {"text": "Pothole outside Pune Station has been there for 2 weeks. Nobody is fixing it.", "coords": c(0.0001, 0.0006), "loc": "Pune Station", "days": 1},
    {"text": "Broken road surface near Pune Station. Bike riders falling daily.", "coords": c(0.0003, 0.0004), "loc": "Pune Station", "days": 0},
    # More diverse Maharashtra locations
    {"text": "Garbage not collected in Kothrud for 5 days. Overflowing bins everywhere.", "coords": c(-0.05, 0.04), "loc": "Kothrud, Pune", "days": 2},
    {"text": "Sewage overflow on Baner Road. Dirty water on footpath.", "coords": c(0.03, -0.02), "loc": "Baner Road, Pune", "days": 1},
    {"text": "No water supply in Hadapsar since 2 days. Residents suffering.", "coords": c(0.06, -0.04), "loc": "Hadapsar, Pune", "days": 2},
    {"text": "Park in Wakad completely neglected. Broken benches, no lights.", "coords": c(-0.03, 0.06), "loc": "Wakad, Pune", "days": 5},
    {"text": "Traffic signal not working at Pune-Nashik Highway crossing. Causing major accidents.", "coords": c(0.015, 0.025), "loc": "Pune-Nashik Highway", "days": 0},
    {"text": "Kachra nahi utha Pimpri mein. Bahut bura smell aa raha hai.", "coords": c(-0.04, -0.03), "loc": "Pimpri, Pune", "days": 1},
    {"text": "Broken footpath on Karve Road. Elderly people falling.", "coords": c(-0.02, 0.03), "loc": "Karve Road, Pune", "days": 3},
    {"text": "Waterlogging near Swargate underpass every time it rains.", "coords": c(0.020, 0.008), "loc": "Swargate, Pune", "days": 0},
    {"text": "Bijli nahi aa rahi Chinchwad mein. 6 ghante se power cut hai.", "coords": c(0.04, -0.03), "loc": "Chinchwad, Pune", "days": 0},
    {"text": "FC Road pothole caused my car tyre to burst. Third incident this month.", "coords": c(0.0079, 0.0029), "loc": "FC Road, Pune", "days": 5},
    {"text": "Street dogs menace near Viman Nagar. Biting incidents reported.", "coords": c(-0.06, -0.01), "loc": "Viman Nagar, Pune", "days": 2},
]


async def seed():
    print("🌱 Starting CivicPulse seed...")
    async with AsyncSessionLocal() as db:
        for i, item in enumerate(SEED_COMPLAINTS):
            lat_val, lon_val = item["coords"]
            created = now - timedelta(days=item["days"])

            complaint = Complaint(
                id=uuid.uuid4(),
                original_text=item["text"],
                language="en",
                location_name=item["loc"],
                location=f"SRID=4326;POINT({lon_val} {lat_val})",
                created_at=created,
            )
            complaint.latitude = lat_val   # type: ignore
            complaint.longitude = lon_val  # type: ignore

            try:
                result = await ingest_complaint(db, complaint)
                print(f"  ✓ [{i:02d}] {item['text'][:55]}... → {result['status']}")
            except Exception as e:
                print(f"  ✗ [{i:02d}] Error: {e}")
                import traceback; traceback.print_exc()
                await db.rollback()

    print("\n✅ Seed complete!")


if __name__ == "__main__":
    asyncio.run(seed())
