"use client";

import { useEffect, useState } from "react";
import QRCode from "react-qr-code";
import { markerText, itemById } from "@kasatgas/shared";
import { getActiveRoom } from "@/lib/roomStore";
import { PageShell, GlassPanel } from "@/components/ui";

interface LootRow {
  code: string;
  itemId: string;
  name: string;
}

export default function MarkerPage() {
  const [myCode, setMyCode] = useState("");
  const [roomCode, setRoomCode] = useState("");
  const [loot, setLoot] = useState<LootRow[]>([]);

  useEffect(() => {
    setMyCode(localStorage.getItem("kstg_mycode") ?? "");
    const room = getActiveRoom();
    if (room) {
      setRoomCode((room.state as any).roomCode ?? "");
      const rows: LootRow[] = [];
      (room.state as any).loot?.forEach((l: any) => {
        if (!l.taken) rows.push({ code: l.code, itemId: l.itemId, name: l.name });
      });
      setLoot(rows);
      room.onStateChange(() => {
        const next: LootRow[] = [];
        (room.state as any).loot?.forEach((l: any) => {
          if (!l.taken) next.push({ code: l.code, itemId: l.itemId, name: l.name });
        });
        setLoot(next);
      });
    }
  }, []);

  return (
    <PageShell
      title="Arena Markers"
      subtitle="Marker QR identitas pemain & titik loot. Print atau tampilkan di layar — hanya marker inilah yang dikenali sistem target."
    >
      {/* my player marker */}
      <GlassPanel ember className="p-5 text-center">
        <p className="font-display text-[10px] uppercase tracking-[0.3em] text-ember">
          Player Marker Kamu
        </p>
        {myCode ? (
          <>
            <div className="mx-auto mt-4 inline-block rounded-xl bg-white p-4">
              <QRCode value={markerText("P", myCode)} size={180} />
            </div>
            <p className="font-display mt-3 text-2xl font-bold tracking-[0.5em]">{myCode}</p>
            <p className="mt-1 text-[10px] text-white/45">
              Tempel di punggung/lengan atau tampilkan di layar HP kedua. Lawan
              memindai ini untuk menguncimu sebagai target.
            </p>
          </>
        ) : (
          <p className="mt-3 text-xs text-white/45">
            Join room dulu untuk mendapatkan kode pemainmu.
          </p>
        )}
      </GlassPanel>

      {/* loot markers */}
      <p className="font-display mt-6 text-[10px] uppercase tracking-[0.3em] text-white/40">
        Loot Markers {roomCode ? `— Arena ${roomCode}` : ""}
      </p>
      {loot.length === 0 ? (
        <p className="mt-2 text-xs text-white/40">
          Tidak ada loot aktif. Marker loot muncul setelah kamu membuat/join room.
        </p>
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {loot.map((l) => (
            <div key={l.code} className="glass rounded-xl p-3 text-center print:border-black">
              <div className="mx-auto inline-block rounded-lg bg-white p-2">
                <QRCode value={markerText("L", l.code)} size={90} />
              </div>
              <p className="font-display mt-2 text-xs font-bold tracking-[0.3em]">{l.code}</p>
              <p className="text-[9px] uppercase tracking-widest text-white/45">
                {itemById(l.itemId)?.name ?? l.itemId}
              </p>
            </div>
          ))}
        </div>
      )}
      <p className="mt-3 text-[10px] text-white/40">
        Tips: print halaman ini lalu tempel marker loot di titik aman arena
        (meja, tiang, dinding). Pindai di dalam match untuk mengambil item.
      </p>
      <button
        onClick={() => window.print()}
        className="font-display mt-4 rounded-lg border border-white/20 px-4 py-2 text-[10px] uppercase tracking-widest text-white/60 hover:border-ember/60 hover:text-ember"
      >
        Print Markers
      </button>
    </PageShell>
  );
}
