"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { BotMessageSquare, Send, Trash2 } from "lucide-react";
import { PageShell } from "@/components/ui";
import { sfx } from "@/lib/audio";

interface Msg {
  role: "user" | "model";
  text: string;
  source?: string;
}

const SUGGESTED = [
  "Bagaimana cara bermain?",
  "Senjata apa yang cocok untuk jarak dekat?",
  "Apa fungsi armor?",
  "Bagaimana cara membuat room dengan teman?",
  "Bukakan pilihan senjata",
];

export default function AiPage() {
  const router = useRouter();
  const [msgs, setMsgs] = useState<Msg[]>([
    {
      role: "model",
      text: "Game AI Navigator siap. Tanyakan strategi, senjata, zona, loot — atau minta aku membukakan halaman.",
    },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [gemini, setGemini] = useState<boolean | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/status").then((r) => r.json()).then((s) => setGemini(Boolean(s.gemini))).catch(() => setGemini(false));
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, busy]);

  async function send(text?: string) {
    const message = (text ?? input).trim();
    if (!message || busy) return;
    setInput("");
    setMsgs((m) => [...m, { role: "user", text: message }]);
    setBusy(true);
    sfx.uiClick();
    try {
      const res = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message,
          history: msgs.slice(-10).map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = await res.json();
      setMsgs((m) => [...m, { role: "model", text: data.text ?? "…", source: data.source }]);
      if (data.action?.type === "navigate") {
        setTimeout(() => router.push(data.action.path), 900);
      }
    } catch {
      setMsgs((m) => [...m, { role: "model", text: "Koneksi AI gagal. Coba lagi." }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <PageShell
      title="AI Navigator"
      subtitle={gemini === null ? "…" : gemini ? "Powered by Gemini" : "Mode offline — Gemini belum dikonfigurasi (set GEMINI_API_KEY)"}
    >
      <div className="glass flex h-[60dvh] flex-col rounded-2xl">
        {/* messages */}
        <div className="flex-1 space-y-3 overflow-y-auto p-4">
          {msgs.map((m, i) => (
            <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed ${
                  m.role === "user"
                    ? "bg-ember/20 text-white"
                    : "glass text-white/80"
                }`}
              >
                {m.role === "model" && (
                  <BotMessageSquare size={13} className="mb-1 text-arcyan" />
                )}
                {m.text}
                {m.source === "offline" && (
                  <span className="mt-1 block text-[8px] uppercase tracking-widest text-white/30">
                    offline
                  </span>
                )}
              </div>
            </div>
          ))}
          {busy && (
            <div className="flex">
              <div className="glass rounded-2xl px-4 py-3 text-xs text-white/50">
                <span className="animate-pulse">memproses…</span>
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>

        {/* suggested */}
        {msgs.length < 3 && (
          <div className="flex gap-2 overflow-x-auto px-4 pb-2">
            {SUGGESTED.map((q) => (
              <button
                key={q}
                onClick={() => send(q)}
                className="whitespace-nowrap rounded-full border border-white/15 px-3 py-1.5 text-[10px] text-white/55 hover:border-ember/60 hover:text-ember"
              >
                {q}
              </button>
            ))}
          </div>
        )}

        {/* input */}
        <div className="flex items-center gap-2 border-t border-white/10 p-3">
          <button
            onClick={() => setMsgs([msgs[0]])}
            className="rounded-lg border border-white/15 p-2.5 text-white/40 hover:text-danger"
            aria-label="Clear chat"
          >
            <Trash2 size={15} />
          </button>
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && send()}
            placeholder="Tanya navigator…"
            className="h-10 flex-1 rounded-lg border border-white/15 bg-black/35 px-3 text-sm outline-none focus:border-ember/60"
          />
          <button
            onClick={() => send()}
            disabled={busy}
            className="rounded-lg border border-ember/70 bg-ember/15 p-2.5 text-ember hover:bg-ember hover:text-black disabled:opacity-40"
            aria-label="Send"
          >
            <Send size={15} />
          </button>
        </div>
      </div>
    </PageShell>
  );
}
