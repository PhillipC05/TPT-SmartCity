# TPT SmartCity Platform — Review Tasks

## Status: [IN PROGRESS] 🟡

### Priority 1 — Critical Security & Correctness

- [x] **Fix SQL injection vulnerabilities** — Replaced string interpolation with parameterized queries:
  - `services/traffic-service/src/index.js` — Fixed INTERVAL concatenation in `/api/traffic/flow` endpoint (lines 345, 363) and `intersection_id` string interpolation
  - `energy-service/src/index.js` — Fixed INTERVAL concatenation in `/api/energy/meters/:id/readings` (line 213) and `/api/energy/forecast` (line 700)
- [x] **Persist user authentication to PostgreSQL** — Replaced in-memory `Map()` with `users` table using parameterized queries in register/login endpoints
- [x] **Fix port configuration mismatches** — Updated orchestrator registration to match docker-compose ports: environment=3003, citizen=3004, safety=3006, water=3007
- [x] **Integrate environment-service with database** — Replaced all hardcoded mock data with PostgreSQL queries; added auto-seeding for all environment tables

### Priority 2 — Consistency & Architecture

- [x] **Unify database connection** — Have `traffic-service` and `energy-service` import from `shared/db/index.js` instead of creating their own `Pool` instances (all other services already use shared).
- [x] **Add input validation library** — Install `joi` or `zod` in all services and add request body validation to POST/PUT endpoints.
- [x] **Add centralized error handling middleware** — Create a shared Express error handler and use it consistently across all services instead of per-endpoint try/catch blocks.
- [x] **Add rate limiting** — Install `express-rate-limit` on the backend gateway and all services.
- [x] **Standardize API response format** — Some services return `{ success, data }`, others return data directly. Pick one convention and apply everywhere.

### Priority 3 — Code Quality & Maintainability

- [x] **Break up traffic-service** — Split `services/traffic-service/src/index.js` (972 lines) into `routes/` and `controllers/` (7 controllers + 7 route files, index.js reduced from 972 to 50 lines)
- [x] **Break up energy-service** — Split `energy-service/src/index.js` (855 lines) into `routes/` and `controllers/` (10 controllers + 9 route files, index.js reduced from 855 to 52 lines)
- [x] **Add structured logging** — Installed `pino` + `express-pino-logger` on traffic-service, energy-service, and environment-service
- [x] **Add environment-service status endpoint** — Added `/api/environment/status` endpoint
- [x] **Remove hardcoded development password from docker-compose.yml** — Uses `${DB_PASSWORD:-development_password_123}` with `.env` default
- [x] **Add .eslintrc and .prettierrc** at repo root with consistent rules

### Priority 4 — Feature Gaps

- [ ] **Implement push notification sending** — Schema has `citizen_notification_subscriptions` but no mechanism to send notifications. Add a notification dispatch endpoint/service.
- [x] **Add environmental alerts API** — Added `/api/environment/alerts` endpoint querying the `environmental_alerts` table in environment-service
- [ ] **Add data retention / partitioning strategy** — Time-series tables (`energy_consumption_readings`, `traffic_sensor_readings`, `parking_occupancy_log`, etc.) will grow unbounded. Add automatic archiving or partitioning.
- [ ] **Replace orchestrator mock data** — `runEquityAudit()` uses `Math.random()` for response times; route optimization uses `Math.random() * 15 + 3` for distances. Replace with real API calls or database queries.
- [ ] **Add health check endpoints to all services** — Some services lack consistent `/health` or `/api/status` endpoints.
- [ ] **Add OpenAPI/Swagger documentation** — Generate API docs for all endpoints.

### Priority 5 — Observability & DevOps

- [ ] **Add Prometheus metrics endpoint** (`/metrics`) to all services for monitoring.
- [ ] **Add structured error tracking** — Integrate with Sentry or similar.
- [ ] **Run the platform end-to-end** — Verify `docker-compose up` works and all services connect to PostgreSQL correctly.
- [ ] **Add end-to-end integration tests** — Test cross-service workflows (e.g., traffic incident → orchestrator alert → citizen notification).

---

## Current Progress

| Priority | Total Tasks | Completed |
|----------|-------------|-----------|
| P1 (Critical) | 4 | 4 |
| P2 (Architecture) | 5 | 5 |
| P3 (Code Quality) | 7 | 7 |
| P4 (Features) | 7 | 1 |
| P5 (DevOps) | 4 | 0 |
| **Total** | **27** | **17** |