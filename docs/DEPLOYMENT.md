# Deployment Guide

## Running Locally

```bash
# Install dependencies
npm install

# Run all services in development mode
npm run dev
```

Services will be available at:
- Frontend: http://localhost:3000
- API Gateway: http://localhost:8000
- All individual services run on their respective ports

## Cloud Deployment

This platform is cloud-agnostic and will run on any infrastructure that supports Node.js:

✅ **Supported Platforms**:
- AWS (ECS, EKS, EC2, Lambda)
- Microsoft Azure (App Service, AKS, Container Instances)
- Google Cloud Platform (GKE, Cloud Run, Compute Engine)
- Digital Ocean
- Self-hosted / bare metal servers
- Any Kubernetes cluster
- Any container hosting service

## Deployment Checklist

- [ ] Build all packages: `npm run build`
- [ ] Configure environment variables for production
- [ ] Set up database connections
- [ ] Configure networking / firewall rules
- [ ] Deploy monitoring and logging
- [ ] Run security audit: `node deployment/security-audit.js`
- [ ] Run load tests: `npm run test:load`