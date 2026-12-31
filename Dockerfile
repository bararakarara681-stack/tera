FROM node:24.22.3-bookworm-slim AS base
WORKDIR /app
COPY package*.json ./
RUN --mount=type=secret,id=ca if [ -f /run/secrets/ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca; fi; npm ci
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
FROM base AS worker
USER node
CMD ["npm","run","dev:worker"]
FROM base AS web
RUN npm run build
USER node
EXPOSE 3000
CMD ["npm","start"]
