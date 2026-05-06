# TPT Smart City Database Schema Design

## 🔹 Overview
This document defines the database architecture following the system requirements outlined in ARCHITECTURE.md.

---

## 🗄️ Database Selection

| Database | Use Case | Purpose |
|---|---|---|
| **PostgreSQL** | Core relational data | Users, accounts, assets, service requests, configurations |
| **TimescaleDB** | Time-series data | All sensor readings, measurements, historical events |
| **Redis** | Caching & real-time | Live state, session data, message queues, rate limiting |
| **MinIO** | Object storage | Media files, documents, reports, 3D assets |

---

## 📊 Core Schema Tables

### 1. Common Tables (PostgreSQL)

```sql
-- System Users & Authentication
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    name VARCHAR(255),
    role VARCHAR(50) NOT NULL DEFAULT 'citizen',
    permissions JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT NOW(),
    last_login TIMESTAMP,
    is_active BOOLEAN DEFAULT true
);

-- Service Registry
CREATE TABLE services (
    id VARCHAR(100) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    status VARCHAR(50) DEFAULT 'offline',
    endpoint VARCHAR(255),
    health_check_url VARCHAR(255),
    last_heartbeat TIMESTAMP,
    enabled BOOLEAN DEFAULT true,
    metadata JSONB DEFAULT '{}'
);

-- Asset Registry (Shared across all modules)
CREATE TABLE assets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    asset_type VARCHAR(100) NOT NULL,
    service_id VARCHAR(100) REFERENCES services(id),
    external_id VARCHAR(255) UNIQUE,
    name VARCHAR(255),
    location GEOGRAPHY(Point, 4326),
    status VARCHAR(50) DEFAULT 'active',
    properties JSONB DEFAULT '{}',
    created_at TIMESTAMP DEFAULT NOW(),
    last_updated TIMESTAMP DEFAULT NOW()
);

-- Audit Log
CREATE TABLE audit_log (
    id BIGSERIAL PRIMARY KEY,
    timestamp TIMESTAMP DEFAULT NOW(),
    user_id UUID REFERENCES users(id),
    action VARCHAR(255) NOT NULL,
    resource_type VARCHAR(100),
    resource_id VARCHAR(255),
    changes JSONB,
    ip_address INET,
    user_agent TEXT
);
```

---

### 2. Time Series Schema (TimescaleDB)

```sql
-- Generic Sensor Readings table (used by all services)
CREATE TABLE sensor_readings (
    time TIMESTAMPTZ NOT NULL,
    asset_id UUID REFERENCES assets(id),
    sensor_type VARCHAR(100) NOT NULL,
    value DOUBLE PRECISION NOT NULL,
    unit VARCHAR(50),
    metadata JSONB DEFAULT '{}'
);

SELECT create_hypertable('sensor_readings', 'time');
CREATE INDEX ON sensor_readings (asset_id, time DESC);
CREATE INDEX ON sensor_readings (sensor_type, time DESC);

-- System Events
CREATE TABLE system_events (
    time TIMESTAMPTZ NOT NULL,
    event_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_service VARCHAR(100),
    event_type VARCHAR(255) NOT NULL,
    severity VARCHAR(50) DEFAULT 'info',
    message TEXT,
    context JSONB DEFAULT '{}'
);

SELECT create_hypertable('system_events', 'time');
```

---

### 3. Module Specific Tables

#### Traffic Service
```sql
CREATE TABLE traffic_sensors (
    asset_id UUID PRIMARY KEY REFERENCES assets(id),
    sensor_model VARCHAR(100),
    direction VARCHAR(50),
    lanes INTEGER,
    last_calibration TIMESTAMP
);

CREATE TABLE traffic_incidents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    location GEOGRAPHY(Point, 4326),
    incident_type VARCHAR(100),
    severity INTEGER,
    status VARCHAR(50),
    reported_at TIMESTAMP DEFAULT NOW(),
    resolved_at TIMESTAMP,
    affected_roads TEXT[]
);
```

#### Energy Service
```sql
CREATE TABLE smart_meters (
    asset_id UUID PRIMARY KEY REFERENCES assets(id),
    meter_id VARCHAR(255) UNIQUE,
    customer_id VARCHAR(255),
    tariff_plan VARCHAR(100),
    last_reading TIMESTAMP
);

CREATE TABLE grid_nodes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    node_type VARCHAR(50),
    capacity DOUBLE PRECISION,
    current_load DOUBLE PRECISION,
    status VARCHAR(50)
);
```

---

## 🔌 Indexing Strategy

| Table | Indexes | Retention Policy |
|---|---|---|
| sensor_readings | time, asset_id, sensor_type | 5 years (aggregated after 30 days) |
| system_events | time, event_type, severity | 1 year |
| audit_log | timestamp, user_id, action | 7 years |
| assets | asset_type, location, status | Permanent |
| users | email, role | Permanent |

---

## 🔒 Security & Access

1. **Row Level Security** enabled on all tables
2. Separate database users per service with minimal permissions
3. Encryption at rest enabled for all databases
4. All queries logged with service attribution
5. Sensitive data fields encrypted at application layer

---

## ✅ Schema Design Principles

1. **Immutable time series data** - All readings are append-only
2. **Shared asset registry** - Single source of truth for all city assets
3. **Service separation** - Each service has its own schema namespace
4. **Extensible design** - JSONB for flexible properties
5. **Auditability first** - All changes fully logged and traceable