# Build context: the repository root (the npm workspaces share one lockfile).
FROM node:24-alpine
WORKDIR /app

COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/payment-mock/package.json apps/payment-mock/
COPY apps/web/package.json apps/web/
RUN npm ci -w apps/payment-mock --include-workspace-root=false --omit=dev

COPY apps/payment-mock apps/payment-mock
WORKDIR /app/apps/payment-mock
USER node
CMD ["npm", "start"]
