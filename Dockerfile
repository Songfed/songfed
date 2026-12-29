# One file for both images: `--target server` and `--target web`.
FROM node:22-bookworm-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH CI=true
RUN npm install --global pnpm@10.28.0
WORKDIR /app

FROM base AS manifests
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/brand/package.json packages/brand/
COPY packages/contract/package.json packages/contract/
COPY packages/i18n/package.json packages/i18n/
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/

FROM manifests AS web-build
RUN pnpm install --frozen-lockfile --filter "@app/web..."
COPY tsconfig.base.json ./
COPY packages packages
COPY apps/web apps/web
RUN pnpm --filter @app/web build

FROM manifests AS server-packages
RUN pnpm install --frozen-lockfile --prod --filter "@app/server..."

FROM manifests AS web-packages
RUN pnpm install --frozen-lockfile --prod --filter "@app/web..."

FROM node:22-bookworm-slim AS server
RUN apt-get update && apt-get install --yes --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 STORAGE_DIR=/data/media
COPY --from=server-packages /app ./
COPY packages packages
COPY apps/server apps/server
RUN mkdir -p /data/media && chown -R node:node /data
USER node
WORKDIR /app/apps/server
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s CMD ["node", "-e", "fetch('http://127.0.0.1:3000/readyz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "src/main.ts"]

FROM node:22-bookworm-slim AS web
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3001
COPY --from=web-packages /app ./
COPY packages packages
COPY --from=web-build /app/apps/web apps/web-built
RUN cp -r apps/web-built/build apps/web/build && cp apps/web-built/server.ts apps/web/ && rm -rf apps/web-built
USER node
WORKDIR /app/apps/web
EXPOSE 3001
HEALTHCHECK --interval=15s --timeout=5s --start-period=15s CMD ["node", "-e", "fetch('http://127.0.0.1:3001/healthz').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "server.ts"]
