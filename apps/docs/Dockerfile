FROM oven/bun:1.3.9
WORKDIR /repo

COPY package.json bun.lock* ./
COPY apps/web/package.json apps/web/package.json
COPY apps/api/package.json apps/api/package.json
COPY apps/docs/package.json apps/docs/package.json
COPY packages/eslint-config/package.json packages/eslint-config/package.json
COPY packages/eslint-plugin-wire-api/package.json packages/eslint-plugin-wire-api/package.json
COPY packages/eslint-plugin-wire-ui/package.json packages/eslint-plugin-wire-ui/package.json
COPY packages/types/package.json packages/types/package.json
COPY packages/ui/package.json packages/ui/package.json
COPY packages/ui-config/package.json packages/ui-config/package.json
COPY packages/config/package.json packages/config/package.json
COPY packages/db/package.json packages/db/package.json
COPY packages/observability/package.json packages/observability/package.json
COPY infra/package.json infra/package.json
RUN bun install

COPY tsconfig.base.json README.md ./
COPY documentation ./documentation
COPY plans ./plans
COPY packages/ui/src ./packages/ui/src
COPY packages/ui-config/src ./packages/ui-config/src
COPY apps/docs/index.html apps/docs/tsconfig.json apps/docs/vite.config.ts apps/docs/vite-plugin-content.ts apps/docs/vite-plugin-seo.ts ./apps/docs/
COPY apps/docs/public ./apps/docs/public
COPY apps/docs/src ./apps/docs/src

WORKDIR /repo/apps/docs
# Compiled into the static site. Unset hides sign-in and sending requests.
ARG VITE_API_URL=""
ENV VITE_API_URL=$VITE_API_URL
# The public address. Unset leaves out the sitemap and canonical links.
ARG VITE_SITE_URL=""
ENV VITE_SITE_URL=$VITE_SITE_URL
RUN bun run build
EXPOSE 3000
CMD ["bun", "run", "preview"]
