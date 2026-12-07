# Build context: the repository root (the npm workspaces share one lockfile).
FROM node:24-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/payment-mock/package.json apps/payment-mock/
COPY apps/web/package.json apps/web/
RUN npm ci -w apps/web --include-workspace-root=false

COPY apps/web apps/web
RUN npm run build -w apps/web

FROM nginx:1-alpine
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
