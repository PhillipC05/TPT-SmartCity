# TPT SmartCity Platform — Review Tasks

## Status: [PENDING] 🔴

### Priority 1 — Critical Security & Correctness

- [x] **Fix SQL injection vulnerabilities** — Replaced string interpolation with parameterized queries:
  - `services/traffic-service/src/index.js` — Fixed INTERVAL concatenation in `/api/traffic/flow` endpoint (lines 345, 363) and `intersection_id` string interpolation
  - `energy-service/src/index.js` — Fixed INTERVAL concatenation in `/api/energy/meters/:id/readings` (line 213) and `/api/energy/forecast` (line 700)
- [ ] **Persist user authentication to PostgreSQL** — Replace in-memory `Map()` in `backend/src/index.js` with a `users` table (add schema, rewrite register/login endpoints)
- [x] **Fix port configuration mismatches** — Updated orchestrator registration to match docker-compose ports: environment=3003, citizen=3004, safety=3006, water=3007
- [ ] **Integrate environment-service with database** — Replace all hardcoded mock data with PostgreSQL queries matching the `air_quality_sensors`, `noise_sensors`, `weather_stations`, `flood_monitoring`, `environmental_reports`, and `environmental_alerts` tables. Add auto-seeding similar to safety-service and citizen-portal.

### Priority 2 — Consistency & Architecture

- [ ] **Unify database connection** — Have `traffic-service` and `energy-service` import from `shared/db/index.js` instead of creating their own `Pool` instances (all other services already use shared).
- [ ] **Add input validation library** — Install `joi` or `zod` in all services and add request body validation to POST/PUT endpoints.
- [ ] **Add centralized error handling middleware** — Create a shared Express error handler and use it consistently across all services instead of per-endpoint try/catch blocks.
- [ ] **Add rate limiting** — Install `express-rate-limit` on the backend gateway and all services.
- [ ] **Standardize API response format** — Some services return `{ success, data }`, others return data directly. Pick one convention and apply everywhere.

### Priority 3 — Code Quality & Maintainability

- [ ] **Break up traffic-service** — Split `services/traffic-service/src/index.js` (972 lines) into `routes/` (intersections, lights, sensors, incidents, transit, parking) and `controllers/`.
- [ ] **Break up energy-service** — Split `energy-service/src/index.js` (855 lines) into `routes/` (zones, meters, readings, grid, renewable, demand, carbon, forecast, alerts).
- [ ] **Add structured logging** — Install `pino` or `morgan` on all services.
- [ ] **Add environment-service status endpoint** — It's the only service without `/api/environment/status` (uses `/api/environment/status` only for /status).
- [ ] **Remove hardcoded development password from docker-compose.yml** — Use `${DB_PASSWORD:-development_password_123}` with a `.env` default instead.
- [ ] **Add .eslintrc and .prettierrc** at repo root with consistent rules.

### Priority 4 — Feature Gaps

- [ ] **Implement push notification sending** — Schema has `citizen_notification_subscriptions` but no mechanism to send notifications. Add a notification dispatch endpoint/service.
- [ ] **Add environmental alerts API** — Schema has `environmental_alerts` table but no API endpoints to query or manage them.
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
| P1 (Critical) | 4 | 2 |
| P2 (Architecture) | 5 | 0 |
| P3 (Code Quality) | 7 | 0 |
| P4 (Features) | 7 | 0 |
| P5 (DevOps) | 4 | 0 |
| **Total** | **27** | **2** |
