-- Enable extensions
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Departments
CREATE TABLE IF NOT EXISTS departments (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    code TEXT NOT NULL UNIQUE,
    categories TEXT[] DEFAULT '{}'
);

-- Complaints
CREATE TABLE IF NOT EXISTS complaints (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    original_text TEXT NOT NULL,
    normalized_text TEXT,
    language TEXT DEFAULT 'en',
    category TEXT,
    department TEXT,
    severity INTEGER DEFAULT 3 CHECK (severity BETWEEN 1 AND 5),
    location GEOGRAPHY(POINT, 4326),
    location_name TEXT,
    entities JSONB DEFAULT '[]',
    embedding vector(384),
    status TEXT DEFAULT 'pending' CHECK (status IN ('pending','linked','reviewed')),
    location_confidence TEXT DEFAULT 'HIGH' CHECK (location_confidence IN ('HIGH','MEDIUM','LOW')),
    submitter_name TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Candidate civic issues
CREATE TABLE IF NOT EXISTS candidate_issues (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    title TEXT NOT NULL,
    summary TEXT,
    category TEXT,
    department TEXT,
    confidence FLOAT DEFAULT 0.0,
    impact_score FLOAT DEFAULT 0.0,
    priority TEXT DEFAULT 'LOW' CHECK (priority IN ('LOW','MEDIUM','HIGH','CRITICAL')),
    location GEOGRAPHY(POINT, 4326),
    radius_meters FLOAT DEFAULT 300,
    location_name TEXT,
    status TEXT DEFAULT 'candidate' CHECK (status IN ('candidate','verified','rejected','merged')),
    complaint_count INTEGER DEFAULT 0,
    temporal_span_days FLOAT DEFAULT 0,
    evidence JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Issue <-> Complaint join
CREATE TABLE IF NOT EXISTS issue_complaints (
    id SERIAL PRIMARY KEY,
    issue_id UUID REFERENCES candidate_issues(id) ON DELETE CASCADE,
    complaint_id UUID REFERENCES complaints(id) ON DELETE CASCADE,
    relationship_score FLOAT DEFAULT 0.0,
    signal_breakdown JSONB DEFAULT '{}',
    UNIQUE(issue_id, complaint_id)
);

-- Authority actions / audit log
CREATE TABLE IF NOT EXISTS authority_actions (
    id SERIAL PRIMARY KEY,
    issue_id UUID REFERENCES candidate_issues(id) ON DELETE CASCADE,
    action TEXT NOT NULL CHECK (action IN ('confirm','reject','merge','split','edit','note')),
    officer TEXT DEFAULT 'authority',
    reason TEXT,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Feedback for future calibration
CREATE TABLE IF NOT EXISTS feedback_log (
    id SERIAL PRIMARY KEY,
    complaint_id UUID REFERENCES complaints(id),
    issue_id UUID REFERENCES candidate_issues(id),
    predicted_confidence FLOAT,
    predicted_signals JSONB,
    authority_action TEXT,
    authority_reason TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_complaints_location ON complaints USING GIST(location);
CREATE INDEX IF NOT EXISTS idx_complaints_embedding ON complaints USING ivfflat(embedding vector_cosine_ops) WITH (lists = 50);
CREATE INDEX IF NOT EXISTS idx_complaints_category ON complaints(category);
CREATE INDEX IF NOT EXISTS idx_complaints_created ON complaints(created_at);
CREATE INDEX IF NOT EXISTS idx_issues_location ON candidate_issues USING GIST(location);
CREATE INDEX IF NOT EXISTS idx_issues_status ON candidate_issues(status);
CREATE INDEX IF NOT EXISTS idx_issue_complaints_issue ON issue_complaints(issue_id);

-- Seed departments
INSERT INTO departments (name, code, categories) VALUES
('Roads & Infrastructure', 'ROADS', ARRAY['pothole','road damage','road repair','infrastructure']),
('Sanitation & Waste', 'SANIT', ARRAY['garbage','waste','drainage','sewage','cleanliness']),
('Electricity & Lighting', 'ELECT', ARRAY['streetlight','power outage','electrical','wiring','electrical hazard']),
('Water Supply', 'WATER', ARRAY['water supply','pipe leak','water quality','waterlogging']),
('Public Safety', 'SAFETY', ARRAY['safety','crime','hazard','accident','injury','death','murder','child safety','medical emergency','road accident','public safety emergency']),
('Fire & Emergency', 'FIRE', ARRAY['fire','arson','blaze','smoke','burning','fire emergency','aag']),
('Parks & Recreation', 'PARKS', ARRAY['park','garden','playground','tree']),
('Transport', 'TRANS', ARRAY['bus','traffic','signal','transport'])
ON CONFLICT DO NOTHING;
