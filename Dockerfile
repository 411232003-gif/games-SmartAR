# Game server (Colyseus + WebSocket) — portable ke Back4App/Koyeb/dll
# Multi-stage: bundle dulu jadi 1 file JS, runtime tanpa tsx → RAM kecil.

FROM node:22-slim AS build
WORKDIR /app
COPY . .
RUN npm install --no-audit --no-fund
RUN npx esbuild apps/game-server/src/index.ts --bundle --platform=node \
    --format=cjs --target=node22 --external:bufferutil \
    --external:utf-8-validate --outfile=server.cjs

FROM node:22-slim
WORKDIR /app
COPY --from=build /app/server.cjs .
ENV NODE_ENV=production
EXPOSE 2567
CMD ["node", "server.cjs"]
