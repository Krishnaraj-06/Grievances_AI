# CivicPulse AI
### "See the problem behind the complaints."

An AI-powered intelligence layer that transforms individual citizen complaints into actionable **Candidate Civic Issues** using multi-signal fusion.

---

## Quick Start

```bash
# 1. Clone and enter project
cd CivicPulse_AI

# 2. Copy env (edit OPENAI_API_KEY if you have one — optional)
cp backend/.env backend/.env.local

# 3. Start all services
docker-compose up --build

# 4. Seed demo data (wait for backend to be healthy first)
docker exec civicpulse_backend python -m scripts.seed

# 5. Open dashboard
open http://localhost:3000
```

---

## Architecture

```
Citizen Complaint
      ↓
Language Detection (langdetect)
      ↓
NLP Extraction (OpenAI GPT-4o-mini OR keyword fallback)
      ↓
Embedding (paraphrase-multilingual-MiniLM-L12-v2 OR OpenAI)
      ↓
Vector Retrieval (pgvector cosine ANN — top-20)
      ↓
Multi-Signal Fusion
  ├── Semantic Similarity     (40%)
  ├── Spatial Proximity       (25%)  ← PostGIS Haversine
  ├── Category Compatibility  (15%)
  ├── Temporal Relevance      (10%)
  └── Entity Overlap          (10%)
      ↓
Candidate Civic Issue (confidence + impact + priority)
      ↓
Authority Dashboard → Confirm / Reject / Merge / Split
```

---

## Services

| Service | URL | Description |
|---|---|---|
| Frontend | http://localhost:3000 | Next.js dashboard |
| Backend API | http://localhost:8000 | FastAPI |
| API Docs | http://localhost:8000/docs | Swagger UI |
| Database | localhost:5432 | PostgreSQL + PostGIS + pgvector |

---

## Key Pages

- `/` — Main dashboard (map-centric, issue intelligence panel)
- `/issues` — All candidate issues list
- `/issues/[id]` — Issue detail with timeline, evidence, complaints
- `/submit` — Citizen complaint submission
- `/evaluate` — Baseline evaluation (keyword vs embedding vs fusion)

---

## Demo Scenarios

### Hero Demo
1. Open dashboard → see complaints on map
2. Click "Rajiv Chowk" cluster → 18 complaints appear
3. Issue panel shows: **Station Road Surface Failure** — Confidence 91%, Impact 88/100, CRITICAL
4. Click "WHY WERE THESE GROUPED?" → see signal breakdown
5. Click "SOURCE COMPLAINTS" → see 18 complaints in Hindi/English/Hinglish
6. Click **VERIFY ISSUE** → status becomes VERIFIED

### Demo 2: Spatial Conflict
- "Pothole near Station Road, Karol Bagh" vs "Pothole near Rajiv Chowk"
- High semantic similarity → but spatial score near 0 (6km apart)
- System keeps them as **separate issues**

### Demo 3: Same Location, Different Issue
- "Garbage near Palika Bazaar" vs "Streetlight broken near Palika Bazaar"
- Same coordinates → but category mismatch (Sanitation vs Electricity)
- System keeps them as **separate issues**

---

## Fusion Weights (configurable in .env)

```
WEIGHT_SEMANTIC=0.40
WEIGHT_SPATIAL=0.25
WEIGHT_CATEGORY=0.15
WEIGHT_TEMPORAL=0.10
WEIGHT_ENTITY=0.10
FUSION_THRESHOLD=0.55
```

---

## Environment Variables

```bash
# backend/.env
DATABASE_URL=postgresql+asyncpg://civicpulse:civicpulse123@db:5432/civicpulse
OPENAI_API_KEY=           # Optional — system works without it
EMBEDDING_PROVIDER=local  # "local" or "openai"
FUSION_THRESHOLD=0.55
```

---

## Tech Stack

- **Frontend**: Next.js 14, TypeScript, Tailwind CSS, MapLibre GL JS, Recharts
- **Backend**: Python 3.11, FastAPI, SQLAlchemy async
- **Database**: PostgreSQL 15 + PostGIS 3.3 + pgvector
- **AI**: sentence-transformers (paraphrase-multilingual-MiniLM-L12-v2), OpenAI GPT-4o-mini (optional)
- **Deployment**: Docker Compose

---

## Important Notes

- Original complaint text is **never overwritten**
- All AI decisions are **explainable** with signal breakdowns
- Authority validation is **mandatory** — AI only produces candidates
- System works **fully offline** with local embedding model
- Authority decisions are logged as **feedback data** for future calibration
