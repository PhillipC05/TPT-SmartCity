# API Reference Documentation

## TPT Smart City Platform REST API

---

## Base URL

```
http://localhost:3000/api
```

---

## Authentication

All API requests require a valid JWT token in the Authorization header:

```http
Authorization: Bearer <your_jwt_token>
```

---

## 📋 API Endpoints

### Health Check
| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/health` | System health status |
| `GET` | `/health/live` | Liveness probe |
| `GET` | `/health/ready` | Readiness probe |

### Traffic Management
| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/traffic/sensors` | List all traffic sensors |
| `GET` | `/traffic/flow` | Real-time traffic flow data |
| `GET` | `/traffic/incidents` | Active traffic incidents |
| `PUT` | `/traffic/lights/:id` | Control traffic light |

### Energy Monitoring
| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/energy/meters` | List smart meters |
| `GET` | `/energy/consumption` | Energy consumption statistics |
| `GET` | `/energy/grid/load` | Current grid load |

### Citizen Portal
| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/citizen/requests` | Create service request |
| `GET` | `/citizen/requests/:id` | Get request status |
| `GET` | `/citizen/announcements` | Public announcements |

---

## Status Codes

| Code | Description |
|------|-------------|
| `200` | Success |
| `201` | Created |
| `400` | Bad Request |
| `401` | Unauthorized |
| `403` | Forbidden |
| `404` | Not Found |
| `500` | Server Error |

---

## Rate Limiting

| Tier | Requests / Minute |
|------|-------------------|
| Public | 60 |
| Authenticated | 300 |
| Administrator | 1000 |

---

For full API documentation visit: https://docs.tptsmartcity.org/api