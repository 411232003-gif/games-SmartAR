import express from "express";
import cors from "cors";
import { createServer } from "http";
import { Server, matchMaker } from "colyseus";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { ROOM_NAME } from "@kasatgas/shared";
import { BattleRoom } from "./rooms/BattleRoom";
import { env, logEnvStatus, persistenceEnabled } from "./config/env";

const app = express();
app.use(express.json());
app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || env.allowedOrigins.includes(origin)) return cb(null, true);
      cb(new Error("origin_not_allowed"));
    },
  })
);

app.get("/", (_req, res) => {
  res.json({ ok: true, service: "kasatgas-game-server" });
});

app.get("/health", (_req, res) => {
  res.json({
    ok: true,
    service: "kasatgas-game-server",
    persistence: persistenceEnabled,
    uptimeSec: Math.round(process.uptime()),
  });
});

/** Public room listing so clients can join by room code. */
app.get("/api/rooms", async (_req, res) => {
  try {
    const rooms = await matchMaker.query({ name: ROOM_NAME });
    res.json(
      rooms.map((r) => ({
        roomId: r.roomId,
        clients: r.clients,
        maxClients: r.maxClients,
        metadata: r.metadata,
      }))
    );
  } catch (e) {
    res.status(500).json({ error: "room_query_failed" });
  }
});

const httpServer = createServer(app);

const gameServer = new Server({
  transport: new WebSocketTransport({ server: httpServer }),
});

gameServer
  .define(ROOM_NAME, BattleRoom)
  // quick-match only joins rooms created with the same mode AND priv=false
  .filterBy(["mode", "priv"]);

logEnvStatus();
httpServer.listen(env.port, env.host, () => {
  console.log(`[kasatgas] game server listening on ${env.host}:${env.port}`);
});
