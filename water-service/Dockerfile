FROM node:20-alpine

WORKDIR /app

COPY shared/ ./shared/

COPY water-service/package*.json ./water-service/
RUN cd water-service && npm ci --only=production

COPY water-service/src/ ./water-service/src/

EXPOSE 3007

USER node

WORKDIR /app/water-service
CMD ["node", "src/index.js"]
