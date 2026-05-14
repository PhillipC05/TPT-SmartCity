# Getting Started Guide

## Welcome to TPT Smart City Platform

This guide will walk you through setting up the development environment and running the platform locally.

---

## Prerequisites

Before you begin, ensure you have the following installed:

| Tool | Minimum Version |
|------|-----------------|
| Node.js | 20.10.0 |
| npm | 10.0.0 |
| Git | 2.40.0 |
| Docker | 24.0.0 |
| Docker Compose | 2.20.0 |

---

## 1. Clone Repository

```bash
git clone https://github.com/PhillipC05/TPT-SmartCity.git
cd platform
```

---

## 2. Install Dependencies

This is a monorepo project. Install all dependencies from the root directory:

```bash
npm install
```

---

## 3. Environment Setup

Copy the example environment file:

```bash
cp .env.example .env
```

Edit the `.env` file with your local configuration.

---

## 4. Start Development Environment

### Option A: Full Platform (Recommended)

```bash
npm run dev
```

This will start:
- Backend API Gateway on port 3000
- All microservices
- Frontend dashboard on port 8080
- Digital Twin viewer on port 8081
- Simulation engine

### Option B: Run Individual Services

```bash
# Start only backend
npm run dev:backend

# Start only citizen portal
npm run dev:citizen-portal

# Start specific service
npm run dev:traffic-service
```

---

## 5. Verify Installation

Once all services are running, open your browser and navigate to:
- Dashboard: http://localhost:8080
- API Documentation: http://localhost:3000/api/docs
- Digital Twin: http://localhost:8081

---

## 6. Run Demo Data

Generate sample city data:

```bash
npm run simulation:generate-demo
```

---

## Next Steps

After installation:
1. Explore the dashboard
2. Run the simulation engine
3. Review the architecture documentation
4. Check out the CONTRIBUTING guide if you want to contribute

---

## Troubleshooting

See TROUBLESHOOTING.md for common issues and solutions.