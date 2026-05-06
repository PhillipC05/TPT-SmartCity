# Troubleshooting Guide

This document contains solutions for common issues encountered during development and deployment.

---

## Common Development Issues

### Issue: Port already in use
**Symptom**: `Error: listen EADDRINUSE: address already in use :::3000`

**Solution**:
1. Find process using the port:
   ```bash
   netstat -ano | findstr :3000
   ```
2. Kill the process:
   ```bash
   taskkill /PID <PROCESS_ID> /F
   ```
3. Or start service on different port:
   ```bash
   PORT=3001 npm run dev:backend
   ```

---

### Issue: Node modules installation fails
**Symptom**: npm install fails with errors

**Solution**:
```bash
# Clear npm cache
npm cache clean --force

# Remove existing node_modules
rmdir /s /q node_modules
del package-lock.json

# Reinstall dependencies
npm install
```

---

### Issue: Docker containers won't start
**Symptom**: Docker compose exits with error code

**Solution**:
1. Check Docker daemon is running
2. Allocate sufficient resources:
   - Minimum 8GB RAM
   - Minimum 4 CPU cores
   - 20GB free disk space
3. Reset Docker to factory defaults if necessary

---

### Issue: Services can't communicate
**Symptom**: Microservice connection errors

**Solution**:
1. Verify all services are running
2. Check `.env` file configuration
3. Ensure network ports are not blocked by firewall
4. Check service health endpoints

---

### Issue: Digital Twin not rendering
**Symptom**: 3D view shows blank screen

**Solution**:
1. Use a modern browser (Chrome, Firefox, Edge)
2. Enable WebGL hardware acceleration
3. Check browser console for errors
4. Ensure graphics drivers are up to date

---

## Performance Issues

### Slow Performance
- Close unused background applications
- Allocate more resources to Docker
- Disable browser extensions
- Run only required services instead of full platform

---

## Logging and Debugging

All services output logs to stdout. To view logs:

```bash
# View all logs
npm run logs

# View specific service logs
npm run logs:traffic-service

# View logs in realtime
npm run logs:follow
```

---

## Getting Additional Help

If you can't find a solution here:
1. Search existing GitHub Issues
2. Create a new bug report with detailed information
3. Include logs, environment details and reproduction steps