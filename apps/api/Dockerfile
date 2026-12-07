# Build context: the repository root (the npm workspaces share one lockfile).
FROM node:24-alpine
# Prisma's schema engine (`migrate deploy`) needs OpenSSL.
RUN apk add --no-cache openssl
WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/prisma.config.ts apps/api/
COPY apps/api/prisma apps/api/prisma
COPY apps/payment-mock/package.json apps/payment-mock/
COPY apps/web/package.json apps/web/
# postinstall runs `prisma generate`. Dev dependencies stay in the image so the
# tests can run inside it.
RUN npm ci -w apps/api --include-workspace-root=false

COPY apps/api apps/api
WORKDIR /app/apps/api
RUN npm run build && chown -R node:node /app/apps/api
USER node
CMD ["npm", "run", "start:docker"]
