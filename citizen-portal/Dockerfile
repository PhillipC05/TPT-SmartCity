FROM node:20-alpine

WORKDIR /app

COPY shared/ ./shared/

COPY citizen-portal/package*.json ./citizen-portal/
RUN cd citizen-portal && npm ci --only=production

COPY citizen-portal/src/ ./citizen-portal/src/

EXPOSE 3004

USER node

WORKDIR /app/citizen-portal
CMD ["node", "src/index.js"]
