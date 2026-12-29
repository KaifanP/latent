# syntax=docker/dockerfile:1
# "web" is the sibling checkout supplied by Compose's additional_contexts.
# Use a different stage name so COPY --from=web refers to that context.
FROM oven/bun:1.4.2 AS web-build
WORKDIR /web
COPY --from=web package.json bun.lock ./
COPY --from=web packages/ ./packages/
RUN bun install --frozen-lockfile
COPY --from=web src/ ./src/
COPY --from=web public/ ./public/
COPY --from=web index.html vite.config.ts tsconfig*.json ./
RUN bun run build

FROM oven/bun:1.4.2 AS api
WORKDIR /app
COPY package.json bun.lock ./
COPY contracts/ ./contracts/
RUN bun install --frozen-lockfile --production
COPY src/ ./src/
COPY scripts/ ./scripts/
COPY tsconfig.json ./

FROM oven/bun:1.4.2 AS runtime
WORKDIR /app
COPY --from=api /app/ ./
COPY --from=web-build /web/dist/ ./web-dist/
ENV WEB_DIST_DIR=/app/web-dist \
    HOST=0.0.0.0 \
    DATABASE_URL=pglite:/app/data/dev.pglite \
    MEDIA_STORAGE=local \
    MEDIA_LOCAL_DIR=/app/data/media \
    PORT=3000
RUN mkdir -p /app/data/media
EXPOSE 3000
# src/index.ts initializes the database and runs migrations before listening.
CMD ["bun", "run", "start"]
