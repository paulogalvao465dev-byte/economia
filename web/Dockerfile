FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npx ng build

FROM nginx:alpine
COPY --from=build /app/dist/web/browser /usr/share/nginx/html
# A imagem do nginx aplica envsubst nos arquivos de /etc/nginx/templates ao iniciar.
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY security-headers.conf /etc/nginx/security-headers.conf
ENV API_UPSTREAM=api:5080 SYNC_UPSTREAM=sync:5090
EXPOSE 80
