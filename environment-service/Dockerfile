FROM node:20-alpine

WORKDIR /app

# Copy shared utilities (imported as ../../shared by service code)
COPY shared/ ./shared/

# Install service dependencies
COPY environment-service/package*.json ./environment-service/
RUN cd environment-service && npm ci --only=production

# Copy service source
COPY environment-service/src/ ./environment-service/src/

EXPOSE 3003

USER node

WORKDIR /app/environment-service
CMD ["node", "src/index.js"]
