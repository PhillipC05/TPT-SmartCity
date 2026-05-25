# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Repository Overview

**TPT Smart City Platform** — An enterprise-grade, modular microservices architecture for comprehensive city management. The system coordinates across 8+ independent domain services (traffic, energy, water, safety, environment, citizen engagement, digital twin, and orchestrator) through a shared PostgreSQL database and event-driven architecture.

**Version:** 0.1.0  
**Type:** Node.js monorepo with npm workspaces  
**Database:** PostgreSQL + Redis (optional caching)  
**Key Framework:** Express.js  

---

## Architecture & Design

### System Layers (top to bottom)

```
User Interfaces (Dashboard, Citizen Portal, Mobile APIs)
    ↓
API Gateway (3000) — Authentication, JWT, rate limiting
    ↓
Cross-Domain Orchestrator (3009) — AI optimization, equity auditing, incident coordination
    ↓
Domain Services (8 independent services on ports 3001-3008)
    - Traffic (3001)           - Energy (3002)          - Environment (3003)
    - Citizen Portal (3004)    - Safety (3006)          - Water (3007)
    - Digital Twin (3008)      - Orchestrator (3009)
    ↓
PostgreSQL Database (5432) — Shared schema, all services write to same DB
    ↓
Redis (6379, optional) — Caching and real-time state
```

### Key Architectural Patterns

1. **Monorepo with Workspaces** — Single `npm install` from root; all services share `shared/` utilities for DB, middleware, health checks, metrics, and error tracking.

2. **Database-Centric Design** — No inter-service HTTP calls. All services query the same PostgreSQL database directly. Schema includes:
   - `users` table for authentication
   - `assets` table (generic asset registry)
   - Service-specific tables (e.g., `traffic_incidents`, `smart_meters`, `air_quality_sensors`)
   - Audit and system event logs

3. **Service Communication** — Services emit events to orchestrator via `/api/event` endpoint; orchestrator coordinates responses. No message queue; real-time updates via REST/WebSocket.

4. **Shared Utilities Pattern** — All services import from `shared/`:
   - `db/index.js` — PostgreSQL connection pool; exports `query(text, params)`, `getClient()`, `testConnection()`. Pool config (size, timeouts, SSL) is fully driven by env vars. No metrics params on `query()` — services use `shared/metrics.js` independently.
   - `middleware/` — Error handling, rate limiting, input validation (Joi), response formatting
   - `middleware/auth.js` — JWT authentication middleware (`createAuthMiddleware()`, `authErrorHandler()`, `requireRole()`). Supports RS256 (default) and HS256. Loads RSA public key from `keys/public.pem` for verification; falls back to HS256 if key missing.
   - `health.js` — `/health`, `/health/live`, `/health/ready` endpoints (Kubernetes-compatible)
   - `metrics.js` — Prometheus metrics (HTTP, DB query duration/counts, custom gauges)
   - `errorTracking.js` — Sentry integration (graceful fallback if DSN missing)

5. **Service Structure** — Each service follows the same pattern:
   - `src/index.js` — Express app setup, middleware, route mounting, server startup
   - `src/routes/*.js` — Express Router instances for logical endpoint groups
   - `src/controllers/*.js` — Business logic; async handlers that call `query()` directly
   - No internal state management (stateless for horizontal scaling)

### Cross-Domain Orchestrator

The orchestrator (port 3009) is the intelligent hub:
- Listens to `/api/event` posts from services
- Caches system state with TTL-based auto-expiry (5 min default)
- Runs prediction analysis every 30s (polynomial regression on metric history)
- Runs equity audits every 5 min (queries real DB for incident response times, resource distribution)
- Coordinates multi-service incident responses (e.g., accident → divert traffic + dispatch safety + increase lighting)
- Generates privacy-preserving reports (anonymizes citizen data at aggregation layer)

---

## Project Structure

```
tpt-smart-city/
├── backend/                  # API Gateway (port 3000)
│   └── src/index.js          # Express setup, JWT, Socket.IO, auth endpoints
│
├── services/
│   └── traffic-service/      # Traffic domain (port 3001)
│
├── energy-service/           # Energy domain (port 3002)
├── environment-service/      # Environment monitoring (port 3003)
├── citizen-portal/           # Citizen engagement (port 3004)
├── safety-service/           # Safety & emergency (port 3006)
├── water-service/            # Water utilities (port 3007)
├── digital-twin/             # 3D city model (port 3008)
├── orchestrator/             # Cross-domain AI engine (port 3009)
│
├── shared/                   # Shared utilities
│   ├── db/index.js           # PostgreSQL pool + query wrapper
│   ├── middleware/
│   │   ├── index.js          # Error handling, validation, rate limiting
│   │   └── auth.js           # JWT auth middleware (RS256/HS256)
│   ├── health.js             # Health check endpoints
│   ├── metrics.js            # Prometheus registry
│   └── errorTracking.js      # Sentry integration
│
├── database/                 # Database initialization
│   ├── schema.sql            # PostgreSQL schema (UUID PKs, CASCADE, partitioned tables)
│   ├── retention.sql         # Partitioning & retention policies
│   └── init.js               # Seed data
│
├── frontend/
│   ├── js/
│   │   └── auth.js           # Shared auth: apiFetch(), login modal, token storage
│   └── *.html                # Per-service dashboards
│
├── keys/                     # RSA key pair for JWT (gitignored)
│   ├── private.pem           # Used by gateway to sign tokens
│   └── public.pem            # Used by all services to verify tokens
│
├── docs/
│   └── swagger.json          # OpenAPI 3.0 spec covering all service endpoints
│
├── docker-compose.yml        # Full stack: postgres, redis, 9 services, prometheus, grafana
├── package.json              # Root workspace config
└── .env.example              # All env vars with defaults
```

---

## Development Workflow

### Prerequisites

- Node.js 20.10.0+ (npm 10+)
- Docker & Docker Compose (for database)
- Git 2.40.0+

### Setup

```bash
git clone https://github.com/PhillipC05/TPT-SmartCity.git
cd platform
npm install
cp .env.example .env
```

### Common Commands

```bash
# Development (all services)
npm run dev                    # Start all services in watch mode

# Production
npm run build                  # Build all workspaces
npm run start                  # Start all services

# Code Quality
npm run lint                   # Run ESLint
npm run format                 # Check Prettier formatting
npm run format:fix             # Auto-fix formatting

# Database
npm run db:init                # Initialize schema + seed data

# Testing
npm run test:integration       # Run integration tests
npm run services:install       # Install all service dependencies

# Docker
docker-compose up -d           # Start full stack
docker-compose down            # Stop all containers
docker-compose logs -f         # Stream logs
```

### Single Service Development

```bash
# Terminal 1: Start database
docker-compose up postgres redis

# Terminal 2: Start service
cd energy-service
npm run dev

# Verify
curl http://localhost:3002/api/energy/status
curl http://localhost:3002/health
curl http://localhost:3002/metrics
```

---

## Service Implementation Guide

### Creating a New Endpoint

All services follow the same pattern.

**1. Route** (energy-service/src/routes/demand.js):

```javascript
const express = require('express');
const controller = require('../controllers/demandController');
const { validate, Joi } = require('../../../shared/middleware');

const router = express.Router();

router.post('/response', 
  validate('body', Joi.object({
    zone_id: Joi.string().required(),
    reduction: Joi.number().min(0).max(100).required()
  })),
  controller.initiateResponse
);

module.exports = router;
```

**2. Controller** (energy-service/src/controllers/demandController.js):

```javascript
const { query } = require('../../../shared/db');
const { asyncHandler } = require('../../../shared/middleware');

const initiateResponse = asyncHandler(async (req, res) => {
  const { zone_id, reduction } = req.body;
  
  const result = await query(
    'INSERT INTO demand_response (zone_id, reduction, created_at) VALUES ($1, $2, NOW()) RETURNING *',
    [zone_id, reduction]
  );
  
  res.created({ event: result.rows[0] });
});

module.exports = { initiateResponse };
```

**3. Mount route** in energy-service/src/index.js:

```javascript
app.use('/api/energy/demand', require('./routes/demand'));
```

**4. Add schema** to database/schema.sql:

```sql
CREATE TABLE demand_response (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  zone_id VARCHAR(100) NOT NULL,
  reduction NUMERIC NOT NULL,
  created_at TIMESTAMP DEFAULT NOW()
);
```

### Response Format

All services use `res.success()`, `res.created()`, or throw errors:

```javascript
// GET success
res.success({ zones: [...], total: 42 });

// POST created (201)
res.created({ event: {...}, message: 'Created' });

// Errors are handled automatically by asyncHandler
```

---

## Database Overview

**Shared tables** (all services access):
- `users` — Authentication and role-based access
- `assets` — Generic registry of physical assets
- `audit_log` — Compliance and debugging
- `system_events` — Immutable event log

**Domain-specific tables**:
- **Traffic:** intersections, traffic_sensors, traffic_incidents, traffic_lights
- **Energy:** smart_meters, grid_nodes, energy_readings, renewable_sources
- **Water:** water_meters, water_quality_sensors, pipes
- **Safety:** emergency_responders, incidents, dispatch_logs
- **Environment:** air_quality_sensors, weather_stations, environmental_alerts
- **Citizen:** citizen_service_requests, citizen_announcements, notifications
- **Digital Twin:** digital_twin_buildings, digital_twin_infrastructure, digital_twin_sensor_sync

**Schema conventions:**
- All primary keys are `UUID DEFAULT gen_random_uuid()`
- Child table foreign keys use `ON DELETE CASCADE` (or `SET NULL` where appropriate)
- High-volume time-series tables (`traffic_sensor_readings`, `energy_consumption_readings`, `water_sensor_readings`) use monthly range partitioning with 6 pre-created partitions and a default partition. See `database/retention.sql` for partition management.

**SQL Injection Prevention:** All queries use parameterized statements:

```javascript
// GOOD
await query('SELECT * FROM traffic_incidents WHERE id = $1', [id]);

// BAD
await query(`SELECT * FROM traffic_incidents WHERE id = '${id}'`);
```

---

## Monitoring & Observability

### Health Checks

All services expose three endpoints:

```bash
curl http://localhost:3001/health/live      # Is process running? (200 OK)
curl http://localhost:3001/health/ready     # Can handle requests? (DB check)
curl http://localhost:3001/health           # Full status + uptime
```

### Prometheus Metrics

Each service exposes `/metrics` with:
- `{service}_http_requests_total` — Request count
- `{service}_http_request_duration_seconds` — Latency histogram
- `{service}_db_queries_total` — Query count
- `{service}_db_query_duration_seconds` — Query latency
- `{service}_db_pool_size` — Connection pool size

### Error Tracking

If `SENTRY_DSN` is set in .env, errors are sent to Sentry. Otherwise, console logging only.

---

## Common Tasks

### Add JWT Auth to a Service

```javascript
const { createAuthMiddleware, authErrorHandler, requireRole } = require('../../../shared/middleware/auth');

// In index.js — apply before routes, after health/metrics
app.use(createAuthMiddleware({ additionalPublicPaths: ['/api/my-service/status'] }));
app.use(authErrorHandler);

// Role-based route guard
router.delete('/resource/:id', requireRole(['admin', 'operator']), controller.delete);
```

### Add Input Validation

```javascript
const { validate, Joi } = require('../../../shared/middleware');

app.post('/endpoint',
  validate('body', Joi.object({
    email: Joi.string().email().required(),
    age: Joi.number().integer().min(0).max(150)
  })),
  asyncHandler(async (req, res) => {
    // Validated input is in req.body
  })
);
```

### Debug Database Issues

```bash
# Check connectivity
curl http://localhost:3001/health/ready

# View database
psql -h localhost -U postgres -d tpt_smartcity
```

### Handle Async Errors

Always wrap async handlers with `asyncHandler`:

```javascript
const { asyncHandler } = require('../../../shared/middleware');

// GOOD
app.get('/data', asyncHandler(async (req, res) => {
  const result = await query('SELECT ...');
  res.success(result.rows);
}));

// BAD (unhandled rejection)
app.get('/data', async (req, res) => {
  const result = await query('SELECT ...');
  res.success(result.rows);
});
```

---

## Troubleshooting

### "ECONNREFUSED 127.0.0.1:5432"

PostgreSQL is not running:

```bash
docker-compose up -d postgres redis
```

### Health checks return database error

```bash
docker-compose ps postgres              # Is it running?
cat .env | grep DATABASE_HOST           # Correct host?
psql -h localhost -U postgres -d tpt_smartcity  # Manual test
```

### Service ports already in use

```bash
PORT=3010 npm run dev
```

### Tests fail with database errors

```bash
docker-compose up -d postgres
npm run db:init
npm run test:integration
```

---

## Code Quality Standards

- **Linting:** `npm run lint` (ESLint)
- **Formatting:** `npm run format:fix` (Prettier)
- **SQL Safety:** All queries use $1, $2 placeholders
- **Error Handling:** Wrap async handlers with `asyncHandler()`
- **Input Validation:** Use Joi schemas on POST/PUT endpoints
- **Database Access:** Import `{ query, getClient, testConnection }` from `shared/db/index.js`. `query(text, params)` — no metrics args.
- **Middleware:** Import from `shared/middleware/index.js`
- **Auth:** Import `{ createAuthMiddleware, authErrorHandler, requireRole }` from `shared/middleware/auth.js`
- **Responses:** Use `res.success()`, `res.created()`, or throw errors
- **Logging:** Pino structured logging on traffic, energy, environment services; other services use `console`

---

## Environment Variables

Key settings in .env (see `.env.example` for the full list):

```bash
# Ports (default shown)
API_GATEWAY_PORT=3000
FRONTEND_PORT=8080
TRAFFIC_SERVICE_PORT=3001
ENERGY_SERVICE_PORT=3002
ENVIRONMENT_SERVICE_PORT=3003
CITIZEN_SERVICE_PORT=3004
SAFETY_SERVICE_PORT=3006
WATER_SERVICE_PORT=3007
DIGITAL_TWIN_PORT=3008
ORCHESTRATOR_PORT=3009

# Service URLs (override for Docker/remote)
TRAFFIC_SERVICE_URL=http://localhost:3001
# ... (same pattern for all services)

# Database
DATABASE_HOST=localhost
DATABASE_PORT=5432
DATABASE_NAME=tpt_smartcity
DATABASE_USER=postgres
DATABASE_PASSWORD=development_password_123
DATABASE_SSL=false
DATABASE_POOL_MAX=20
DATABASE_IDLE_TIMEOUT=30000
DATABASE_CONNECT_TIMEOUT=5000

# Security — JWT
JWT_SECRET=your_secure_key_here        # HS256 fallback only
JWT_ALGORITHM=RS256                    # RS256 (default) or HS256
JWT_PRIVATE_KEY_PATH=./keys/private.pem
JWT_PUBLIC_KEY_PATH=./keys/public.pem
BCRYPT_ROUNDS=12

# Observability
SENTRY_DSN=                    # Leave blank to disable
SENTRY_TRACES_SAMPLE_RATE=0.1
```

### RSA Key Generation

RS256 is the default JWT algorithm. Generate keys before first run:

```bash
mkdir keys
openssl genrsa -out keys/private.pem 2048
openssl rsa -in keys/private.pem -pubout -out keys/public.pem
```

The `keys/` directory is gitignored. Services only need `public.pem`; the gateway uses `private.pem` to sign tokens.

---

## Service Ports Reference

```
3000 — API Gateway
3001 — Traffic Service
3002 — Energy Service
3003 — Environment Service
3004 — Citizen Portal
3006 — Safety Service
3007 — Water Service
3008 — Digital Twin
3009 — Orchestrator
5432 — PostgreSQL
6379 — Redis
8080 — Frontend Dashboard
9090 — Prometheus
3100 — Grafana
```
