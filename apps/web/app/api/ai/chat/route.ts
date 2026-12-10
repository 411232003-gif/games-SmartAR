import { NextResponse } from "next/server";
import { z } from "zod";
import { buildSystemPrompt, ALLOWED_PATHS, AI_ROUTES } from "@/lib/aiKnowledge";
import { WEAPONS, weaponById } from "@kasatgas/shared";

export const runtime = "nodejs";

const BodySchema = z.object({
  message: z.string().min(1).max(1000),
  history: z
    .array(z.object({ role: z.enum(["user", "model"]), text: z.string().max(2000) }))
    .max(20)
    .default([]),
});

interface AiReply {
  text: string;
  action?: { type: "navigate"; path: string };
  source: "gemini" | "offline";
}

/* ---------- offline rule-based responder (no API key needed) ---------- */
function offlineAnswer(message: string): AiReply {
  const m = message.toLowerCase();

  // navigation intents
  for (const [key, path] of Object.entries(AI_ROUTES)) {
    const wantsOpen = /buka|pergi|ke halaman|navigasi|open|lihat|tampilkan/.test(m);
    if (wantsOpen && m.includes(key)) {
      return {
        text: `Siap, membuka ${path}.`,
        action: { type: "navigate", path },
        source: "offline",
      };
    }
  }

  // weapon recommendation
  const cat = m.includes("sniper") ? "sniper_rifle"
    : m.includes("shotgun") ? "shotgun"
    : m.includes("smg") ? "submachine_gun"
    : m.includes("pistol") ? "pistol"
    : m.includes("melee") || m.includes("pedang") ? "melee"
    : m.includes("rifle") || m.includes("ar") ? "assault_rifle"
    : null;
  if (cat || m.includes("senjata")) {
    const list = cat ? WEAPONS.filter((w) => w.category === cat) : WEAPONS;
    const best = [...list].sort((a, b) => b.damage * b.pellets - a.damage * a.pellets)[0];
    return {
      text: cat
        ? `Untuk ${cat.replace("_", " ")}, ${best.name} paling mematikan (dmg ${best.damage}x${best.pellets}, range ${best.rangeMeters}m). Cek statistik lengkap di Arsenal.`
        : `Ada ${WEAPONS.length} senjata: AR serbaguna (Vortex AR-01), SMG jarak dekat (Phantom SMG-07), Shotgun burst (Titan), Sniper presisi (Shadow), Pistol cadangan (Nova), dan Pulse Blade untuk melee. Rekomendasi awal: Vortex AR-01 + Nova Pistol.`,
      source: "offline",
    };
  }
  if (m.includes("armor")) {
    return { text: "Armor menyerap 60% damage sampai habis (maks 100). Ambil Armor Plate dari loot marker atau bawa di slot utility.", source: "offline" };
  }
  if (m.includes("loot") || m.includes("item")) {
    return { text: "Loot diambil dengan memindai marker QR bertulis KSTG:L:xxxx yang ditempel di arena. Saat marker terlihat di kamera, tombol AMBIL muncul. Isi: ammo, medkit, armor, Scan Pulse.", source: "offline" };
  }
  if (m.includes("room") || m.includes("teman") || m.includes("squad")) {
    return {
      text: "Buka halaman Play → pilih mode → 'Buat' untuk room privat (kode otomatis) lalu share kodenya ke teman, atau 'Join' dengan kode mereka.",
      action: { type: "navigate", path: "/play" },
      source: "offline",
    };
  }
  if (m.includes("zona") || m.includes("zone")) {
    return { text: "Safe zone mengecil bertahap. Sebelum mengecil ada peringatan 10 detik. Kalau GPS aktif dan kamu di luar zona, HP terkuras tiap detik — makin larut makin sakit.", source: "offline" };
  }
  if (m.includes("cara main") || m.includes("cara bermain") || m.includes("mulai")) {
    return {
      text: "Alurnya: 1) Pilih loadout di Arsenal, 2) Play → quick match / room kode, 3) Ready di staging, 4) Izinkan kamera & pegang HP landscape, 5) Bidik marker QR lawan & tembak. Menangkan dengan jadi yang terakhir hidup.",
      action: { type: "navigate", path: "/arsenal" },
      source: "offline",
    };
  }
  const named = WEAPONS.find((w) => m.includes(w.name.toLowerCase().split(" ")[0]));
  if (named) {
    return {
      text: `${named.name}: damage ${named.damage}x${named.pellets}, ${named.rpm}rpm, akurasi ${Math.round(named.accuracy * 100)}%, range ${named.rangeMeters}m, mag ${named.magazine || "∞"}. ${named.description}`,
      source: "offline",
    };
  }
  return {
    text: "Aku bisa bantu soal senjata, item, zona, room, dan cara main — atau membukakan halaman (arsenal, inventory, play, dll). Coba: 'senjata apa yang cocok jarak dekat?'",
    source: "offline",
  };
}

/* ---------- Gemini ---------- */
async function geminiAnswer(
  message: string,
  history: { role: string; text: string }[]
): Promise<AiReply | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  const model = process.env.GEMINI_MODEL || "gemini-1.5-flash";

  const body = {
    systemInstruction: { parts: [{ text: buildSystemPrompt() }] },
    contents: [
      ...history.map((h) => ({ role: h.role, parts: [{ text: h.text }] })),
      { role: "user", parts: [{ text: message }] },
    ],
    tools: [
      {
        functionDeclarations: [
          {
            name: "navigate",
            description: "Navigasikan pengguna ke halaman aplikasi KASATGAS.",
            parameters: {
              type: "object",
              properties: {
                path: { type: "string", enum: ALLOWED_PATHS },
              },
              required: ["path"],
            },
          },
        ],
      },
    ],
  };

  let res: Response | null = null;
  // Free-tier models occasionally spike 503 — retry once before falling back.
  for (let attempt = 0; attempt < 2; attempt++) {
    res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(15_000),
      }
    );
    if (res.status !== 503) break;
    await new Promise((r) => setTimeout(r, 800));
  }
  if (!res || !res.ok) throw new Error(`gemini_${res?.status}`);

  const data = await res.json();
  const parts: any[] = data?.candidates?.[0]?.content?.parts ?? [];
  let text = "";
  let action: AiReply["action"];
  for (const p of parts) {
    if (p.text) text += p.text;
    if (p.functionCall?.name === "navigate") {
      const path = String(p.functionCall.args?.path ?? "");
      if ((ALLOWED_PATHS as string[]).includes(path)) {
        action = { type: "navigate", path };
      }
    }
  }
  return { text: text || "Siap.", action, source: "gemini" };
}

export async function POST(req: Request) {
  const parsed = BodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "bad_request" }, { status: 400 });
  }
  const { message, history } = parsed.data;

  try {
    const ai = await geminiAnswer(message, history);
    if (ai) return NextResponse.json(ai);
  } catch (e) {
    console.warn("[ai] gemini failed, offline fallback:", e);
  }
  return NextResponse.json(offlineAnswer(message));
}
