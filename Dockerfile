# Game server (Colyseus + WebSocket) — portable ke Koyeb/Zeabur/Back4App/dll
FROM node:22-slim
WORKDIR /app
COPY . .
RUN npm install --no-audit --no-fund
ENV NODE_ENV=production
EXPOSE 2567
# HOST+PORT dibaca dari env oleh env.ts (PORT di-inject host otomatis)
CMD ["npx", "tsx", "apps/game-server/src/index.ts"]
