FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
EXPOSE 5090
CMD ["npx", "tsx", "src/server.ts"]
