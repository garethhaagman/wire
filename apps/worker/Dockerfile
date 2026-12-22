FROM oven/bun:1.3.9 AS base
WORKDIR /repo

FROM base AS deps
COPY package.json bun.lock* ./
COPY apps/worker/package.json apps/worker/package.json
COPY packages/types/package.json packages/types/package.json
COPY packages/config/package.json packages/config/package.json
COPY packages/db/package.json packages/db/package.json
COPY packages/harness/package.json packages/harness/package.json
COPY infra/package.json infra/package.json
RUN bun install

FROM deps AS build
COPY tsconfig.base.json ./
COPY packages/types ./packages/types
COPY packages/config ./packages/config
COPY packages/db ./packages/db
COPY packages/harness ./packages/harness
COPY apps/worker ./apps/worker

FROM build AS runtime
ENV NODE_ENV=production
WORKDIR /repo/apps/worker
CMD ["bun", "src/main.ts"]
