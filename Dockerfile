FROM node:20-alpine

WORKDIR /app

RUN npm install -g npm@10

COPY package*.json ./
COPY package-lock.json ./

RUN npm ci

COPY . .

RUN npm run build

EXPOSE 3000 8080 8081

CMD ["npm", "start"]