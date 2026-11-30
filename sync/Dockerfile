FROM node:22-alpine
RUN apk add --no-cache tzdata
ENV TZ=America/Sao_Paulo
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
EXPOSE 5090
CMD ["npx", "tsx", "src/server.ts"]
