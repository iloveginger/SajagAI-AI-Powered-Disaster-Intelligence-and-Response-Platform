-- Sajag AI Agentic Disaster Response Platform Schema (PostgreSQL)

CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255),
    role VARCHAR(32) NOT NULL DEFAULT 'responder',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS incidents (
    id UUID PRIMARY KEY,
    incident_type VARCHAR(32) NOT NULL DEFAULT 'other',
    original_description TEXT NOT NULL,
    translated_description TEXT,
    original_transcript TEXT,
    detected_language VARCHAR(64),
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    location_accuracy DOUBLE PRECISION,
    resolved_address VARCHAR(400),
    people_affected INTEGER,
    people_trapped INTEGER,
    injuries_reported INTEGER,
    road_blocked BOOLEAN NOT NULL DEFAULT FALSE,
    assistance_required JSONB NOT NULL DEFAULT '[]'::jsonb,
    ai_summary TEXT,
    ai_suggested_severity VARCHAR(32),
    confirmed_severity VARCHAR(32),
    ai_confidence DOUBLE PRECISION,
    ai_error TEXT,
    status VARCHAR(32) NOT NULL DEFAULT 'new',
    idempotency_key VARCHAR(128) UNIQUE,
    is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
    response_notes TEXT,
    corrected_by_human BOOLEAN NOT NULL DEFAULT FALSE,
    reported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS authorities (
    id UUID PRIMARY KEY,
    organization_name VARCHAR(180) UNIQUE NOT NULL,
    organization_type VARCHAR(64) NOT NULL,
    phone_number VARCHAR(40) NOT NULL,
    sms_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    email VARCHAR(255),
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    service_area VARCHAR(200) NOT NULL,
    service_radius_km DOUBLE PRECISION NOT NULL DEFAULT 50.0,
    supported_incident_types JSONB NOT NULL DEFAULT '[]'::jsonb,
    availability_status VARCHAR(32) NOT NULL DEFAULT 'available',
    is_verified BOOLEAN NOT NULL DEFAULT TRUE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    last_verified_at TIMESTAMPTZ,
    is_demo BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notifications (
    id UUID PRIMARY KEY,
    incident_id UUID NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
    authority_id UUID REFERENCES authorities(id) ON DELETE SET NULL,
    channel VARCHAR(32) NOT NULL DEFAULT 'sms',
    recipient VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    provider_message_id VARCHAR(160),
    delivery_status VARCHAR(32) NOT NULL DEFAULT 'pending',
    is_simulated BOOLEAN NOT NULL DEFAULT TRUE,
    attempt_count INTEGER NOT NULL DEFAULT 1,
    sent_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ,
    error_message TEXT
);

CREATE TABLE IF NOT EXISTS incident_assignments (
    id UUID PRIMARY KEY,
    incident_id UUID NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
    authority_id UUID NOT NULL REFERENCES authorities(id) ON DELETE CASCADE,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    acknowledged_at TIMESTAMPTZ,
    assignment_status VARCHAR(32) NOT NULL DEFAULT 'notified'
);

CREATE TABLE IF NOT EXISTS agent_action_logs (
    id UUID PRIMARY KEY,
    incident_id UUID NOT NULL REFERENCES incidents(id) ON DELETE CASCADE,
    action_name VARCHAR(80) NOT NULL,
    input_summary TEXT,
    output_summary TEXT,
    status VARCHAR(32) NOT NULL DEFAULT 'success',
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
