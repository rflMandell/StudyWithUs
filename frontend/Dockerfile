# Build stage
FROM node:20-alpine AS builder
WORKDIR /app

# Copy workspace manifests to leverage Docker layer caching
COPY package.json package-lock.json ./
COPY packages/shared/package.json ./packages/shared/
COPY frontend/package.json ./frontend/
COPY mobile/package.json ./mobile/

RUN npm ci --workspace=@studywithus/shared --workspace=studywithus-frontend

# Copy required workspace sources and build
COPY packages/shared ./packages/shared
COPY frontend ./frontend

RUN npm run build:shared && npm run build --workspace=studywithus-frontend

# Production stage with Nginx
FROM nginx:alpine
COPY --from=builder /app/frontend/dist /usr/share/nginx/html
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
