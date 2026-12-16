# CivicPulse AI

**Multi-Signal Geospatial and Semantic Civic Grievance Intelligence Platform**

---

## 1. Project Overview

CivicPulse AI transforms raw citizen complaints (English, Hindi, and Hinglish) into structured, explainable **Candidate Civic Issues** using a five-signal fusion engine combining semantic embeddings, PostGIS spatial proximity, category/department compatibility, temporal decay, and extracted entity overlap. Civic authorities review candidate clusters on an interactive MapLibre GL dashboard to confirm, reject, merge, or split issues without ever mutating the original citizen complaint.

---

## 2. Problem Statement

Municipal grievance portals receive hundreds of duplicate or fragmented complaints describing the same underlying infrastructure failure (e.g., waterlogging or broken streetlights near a transit hub) across multiple languages and phrasings. Pure keyword or semantic clustering merges distinct issues in different neighborhoods, while purely spatial clustering conflates unrelated problems at the same intersection. CivicPulse AI fuses semantic, spatial, category, temporal, and entity signals with transparent score breakdowns and mandatory human-in-the-loop validation.

---

## 3. Key Features

- **Multilingual NLP & Safety Override (`backend/app/services/nlp.py`)**: Language detection (`langdetect` + Hinglish heuristic), optional OpenAI `gpt-4o-mini` structured extraction with full offline keyword fallback, and deterministic `severity=5` overrides for life-threatening hazards.
- **Multi-Signal Fusion Engine (`backend/app/services/fusion.py`)**: Combines configurable weights—Semantic (`0.40`), Spatial PostGIS Haversine (`0.25`), Category (`0.15`), Temporal (`0.10`), and Entity Overlap (`0.10`)—and surfaces explicit mismatch warnings.
- **Vector + Geospatial Storage (`PostgreSQL + pgvector + PostGIS`)**: 384-dim `paraphrase-multilingual-MiniLM-L12-v2` embeddings indexed alongside `Geography(POINT, 4326)` geometries.
- **Impact & Priority Scoring**: Computes `0–100` impact scores (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`) from severity, volume, persistence, spatial radius, and vulnerable-location overrides.
- **Interactive Authority Dashboard (`frontend/`)**: Next.js 14 + MapLibre GL hotspot map, issue detail timelines, signal breakdown bars, and authority audit actions (`confirm`, `reject`, `merge`, `split`).

---

## 4. Architecture Diagram

```mermaid
flowchart LR
    UI["Next.js 14 Dashboard<br/>(MapLibre GL + Recharts)"] -->|REST API| API["FastAPI Backend<br/>(backend/app/main.py)"]
    API --> NLP["NLP & Safety Override<br/>(nlp.py)"]
    API --> Emb["Embedding Provider<br/>(SentenceTransformers / OpenAI)"]
    API --> Fusion["Multi-Signal Fusion Engine<br/>(fusion.py)"]
    API --> DB[("PostgreSQL + PostGIS + pgvector")]
```

---

## 5. System Workflow

```mermaid
sequenceDiagram
    participant Citizen as Citizen / Seed Script
    participant API as FastAPI (/complaints)
    participant NLP as NLP + Embedding
    participant DB as Postgres + pgvector + PostGIS
    participant Fusion as Fusion Engine

    Citizen->>API: POST /complaints/ (text, lat, lon, location_name)
    API->>NLP: Detect language, classify, compute 384-d embedding
    API->>DB: Query pgvector ANN candidates
    API->>Fusion: Score semantic + spatial + category + temporal + entity
    Fusion-->>API: Candidate issue match or new issue cluster
    API->>DB: Persist Complaint + CandidateIssue + signal breakdown
```

---

## 6. Technology Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | Next.js 14, React 18, TypeScript, Tailwind CSS, MapLibre GL, Recharts, Framer Motion |
| **Backend** | Python 3.12, FastAPI, SQLAlchemy (asyncpg), GeoAlchemy2, Pydantic v2, Shapely |
| **Database** | PostgreSQL + PostGIS + `pgvector` (`db/Dockerfile`, `backend/scripts/init.sql`) |
| **AI / NLP** | `sentence-transformers` (`paraphrase-multilingual-MiniLM-L12-v2`), `langdetect`, OpenAI (optional) |
| **Infrastructure & CI** | Docker Compose, GitHub Actions (`.github/workflows/ci.yml`), `pytest` |

---

## 7. Repository Structure

```text
Grievances_AI/
├── .github/workflows/ci.yml        # Backend pytest + Frontend Next.js build CI
├── backend/
│   ├── app/
│   │   ├── api/                    # complaints, issues, analytics routers
│   │   ├── models/                 # SQLAlchemy + GeoAlchemy2 + pgvector ORM models
│   │   ├── schemas/                # Pydantic v2 request/response schemas
│   │   ├── services/               # nlp, embedding, fusion, issue_manager, evaluation
│   │   ├── config.py               # Pydantic Settings
│   │   ├── database.py             # Async SQLAlchemy session setup
│   │   └── main.py                 # FastAPI app & CORS configuration
│   ├── scripts/                    # init.sql & seed.py
│   ├── tests/                      # Unit & API validation pytest suite
│   ├── .env.example
│   ├── pyproject.toml
│   └── requirements.txt
├── db/Dockerfile                   # Postgres + PostGIS + pgvector image
├── frontend/
│   ├── src/app/                    # /, /issues, /issues/[id], /submit, /evaluate, /import
│   ├── src/components/             # CivicMap, IssueList, IssuePanel, UI widgets
│   └── .env.local.example
├── docker-compose.yml
└── LICENSE
```

---

## 8. Installation & Configuration

```bash
git clone https://github.com/Krishnaraj-06/Grievances_AI.git
cd Grievances_AI
cp backend/.env.example backend/.env
cp frontend/.env.local.example frontend/.env.local
```

### Environment Variables (`backend/.env`)

| Variable | Default | Description |
| :--- | :--- | :--- |
| `DATABASE_URL` | `postgresql+asyncpg://civicpulse:civicpulse123@db:5432/civicpulse` | Async PostgreSQL connection |
| `SYNC_DATABASE_URL` | `postgresql://civicpulse:civicpulse123@db:5432/civicpulse` | Sync DB connection |
| `EMBEDDING_PROVIDER` | `local` | `local` (`SentenceTransformer`) or `openai` |
| `OPENAI_API_KEY` | `""` | Optional OpenAI key (system works offline when unset) |
| `CORS_ORIGINS` | `http://localhost:3001,http://localhost:3000` | Comma-separated allowed origins |
| `WEIGHT_SEMANTIC`, `WEIGHT_SPATIAL`, `WEIGHT_CATEGORY`, `WEIGHT_TEMPORAL`, `WEIGHT_ENTITY` | `0.40, 0.25, 0.15, 0.10, 0.10` | Multi-signal fusion weights |
| `FUSION_THRESHOLD` | `0.55` | Minimum score to link complaint to issue |

---

## 9. Running Instructions

```bash
docker compose up --build -d
docker exec civicpulse_backend python -m scripts.seed
```

* Frontend Dashboard: `http://localhost:3001`
* Backend API & Swagger UI: `http://localhost:8001/docs`

---

## 10. API Documentation

| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/health` | Service health check |
| `POST` | `/complaints/` | Submit & ingest citizen complaint (validates lat/lon bounds) |
| `GET` | `/complaints/`, `/complaints/stats` | List complaints & summary counts |
| `GET` | `/issues/`, `/issues/stats`, `/issues/{id}` | Query candidate civic issues & linked complaint breakdowns |
| `GET` | `/analytics/dashboard`, `/analytics/hotspots` | Dashboard metrics, trends, and hotspot coordinates |

---

## 11. Testing Instructions

```bash
cd backend
pytest -v
```

Tests verify multi-signal fusion scoring (`exact_duplicate`, spatial conflict separation, impact priority overrides), cosine similarity edge cases, offline NLP fallback & critical hazard overrides, `/health`, and Pydantic coordinate bounds validation (`422`).

---

## 12. Engineering Decisions

- **Non-Destructive Audit Trail**: Original citizen complaints (`original_text`) are immutable; NLP normalization, clustering, and authority merge/reject decisions are tracked separately in `candidate_issues` and `authority_actions`.
- **Offline-First Local Embeddings & Rules**: Defaults to multilingual `SentenceTransformer` + keyword classification so the pipeline functions without external LLM dependencies.
- **Safety-First Keyword Override**: Life-threatening keywords (fire, live wire, injury, accident) deterministically force `severity=5` and `CRITICAL` priority regardless of LLM output.

---

## 13. Demo Pages

* `/` — Map-centric issue intelligence dashboard
* `/issues` & `/issues/[id]` — Candidate issue list, signal breakdowns, and authority verification
* `/submit` — Citizen complaint submission form
* `/evaluate` — Baseline comparison view

---

## 14. Limitations & Future Improvements

- **Coordinate / Auth Hardening**: Authority action endpoints (`/issues/*` mutations) do not yet require user JWT authentication; adding role-based authority auth is recommended before multi-user deployment.
- **OpenAI Embedding Dimensionality**: When `EMBEDDING_PROVIDER=openai`, embeddings are truncated to 384 dims and L2-normalized to match the local `pgvector` schema rather than using a separate 1536-dim column.
- **DB Integration Tests**: Current `pytest` coverage exercises fusion, NLP, validation, and `/health` without requiring a live PostGIS/pgvector container in CI.
