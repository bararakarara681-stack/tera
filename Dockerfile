FROM node:24.22.3-bookworm-slim AS base
WORKDIR /app
COPY package*.json ./
RUN --mount=type=secret,id=ca if [ -f /run/secrets/ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca; fi; npm ci
COPY . .
# Local workspaces can use umask 077. Keep application code owned by root.
RUN find . -path ./node_modules -prune -o -exec chmod a+rX {} + \
    && mkdir -p /app/storage && chown node:node /app/storage
ENV NEXT_TELEMETRY_DISABLED=1
FROM base AS worker
USER node
CMD ["npm","run","dev:worker"]
FROM base AS web
RUN npm run build
USER node
EXPOSE 3000
CMD ["npm","start"]
