FROM node:20-alpine

WORKDIR /app

COPY shared/ ./shared/

COPY safety-service/package*.json ./safety-service/
RUN cd safety-service && npm ci --only=production

COPY safety-service/src/ ./safety-service/src/

EXPOSE 3006

USER node

WORKDIR /app/safety-service
CMD ["node", "src/index.js"]
