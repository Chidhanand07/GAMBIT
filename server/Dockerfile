# Game server image (Northflank builds this file; see docs/deploy/northflank.md).
# The Node major is pinned here, in .nvmrc and in package.json `engines` (NODE-01).
FROM node:26-alpine

ENV NODE_ENV=production
WORKDIR /app

# Install exactly what the lockfile says, without dev dependencies.
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

COPY . .

# Least privilege: the image's unprivileged user.
USER node

# The server listens on PORT, 3001 by default; the Northflank service port is 3001.
EXPOSE 3001

# `node` directly (not `npm start`) so SIGTERM reaches the process.
CMD ["node", "server.js"]
