# syntax=docker/dockerfile:1
# One recipe, two images (web/src/lib/app-surface.ts): NEXT_PUBLIC_APP_SURFACE=admin builds the platform-administration
# console, saas the product. Build context: the repository root (npm workspaces, dependencies hoisted there):
#   docker compose --profile admin build admin-web
# No secret is ever passed to this build: the two URLs below are public addresses, inlined in the browser bundle.

# Debian (glibc) like the machines the lockfile is resolved on, pinned by digest.
ARG NODE_IMAGE=node:22.22.1-bookworm-slim@sha256:4f77a690f2f8946ab16fe1e791a3ac0667ae1c3575c3e4d0d4589e9ed5bfaf3d

FROM ${NODE_IMAGE} AS deps
WORKDIR /repo
COPY package.json package-lock.json ./
COPY web/package.json web/package.json
COPY api/package.json api/package.json
RUN npm ci --workspace web --include-workspace-root --no-audit --no-fund

FROM deps AS build
COPY web ./web
ARG NEXT_PUBLIC_APP_SURFACE=saas
ARG NEXT_PUBLIC_API_URL=http://localhost:3001/api/v1
ARG API_INTERNAL_ORIGIN=
ENV NEXT_PUBLIC_APP_SURFACE=${NEXT_PUBLIC_APP_SURFACE} \
    NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL} \
    API_INTERNAL_ORIGIN=${API_INTERNAL_ORIGIN} \
    NEXT_OUTPUT=standalone \
    NEXT_TELEMETRY_DISABLED=1
RUN npm --prefix web run build

FROM ${NODE_IMAGE} AS runtime
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
WORKDIR /app
# The standalone server and only what it needs; owned by root, run as the unprivileged `node` user (read-only at run time).
COPY --from=build /repo/web/.next/standalone ./
COPY --from=build /repo/web/.next/static ./web/.next/static
COPY --from=build /repo/web/public ./web/public
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
CMD ["node", "web/server.js"]
