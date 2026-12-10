"use client";

import { useState } from "react";
import { ITEMS, itemById, RARITY_COLOR } from "@kasatgas/shared";
import { getInventory, storeInventory, type InvEntry } from "@/lib/player";
import { PageShell, GlassPanel, EmberButton } from "@/components/ui";
import { sfx } from "@/lib/audio";

const CATS = ["all", "medkit", "armor", "ammo", "utility", "special"] as const;

export default function InventoryPage() {
  const [inv, setInv] = useState<InvEntry[]>(() => getInventory());
  const [cat, setCat] = useState<(typeof CATS)[number]>("all");
  const [msg, setMsg] = useState("");

  const rows = inv
    .map((e) => ({ ...e, def: itemById(e.itemId) }))
    .filter((e) => e.def && (cat === "all" || e.def.category === cat));

  function useItem(id: string) {
    const def = itemById(id);
    if (!def) return;
    // Consumables are resolved server-side during a match. Outside a match,
    // only the utility equip is meaningful — everything else is held for combat.
    setMsg(`${def.name} siap dipakai di dalam pertandingan.`);
    sfx.uiClick();
  }

  function dropItem(id: string) {
    const def = itemById(id);
    const next = inv
      .map((e) => (e.itemId === id ? { ...e, qty: e.qty - 1 } : e))
      .filter((e) => e.qty > 0);
    setInv(next);
    storeInventory(next);
    setMsg(`${def?.name} dibuang.`);
    sfx.uiClick();
  }

  return (
    <PageShell title="Inventory" subtitle="Kapasitas: 24 slot. Perubahan tervalidasi — item consumable diproses server saat match.">
      <div className="flex flex-wrap gap-2">
        {CATS.map((c) => (
          <button
            key={c}
            onClick={() => setCat(c)}
            className={`font-display rounded-full border px-3 py-1 text-[10px] uppercase tracking-widest transition-colors ${
              cat === c ? "border-ember/70 text-ember" : "border-white/15 text-white/45"
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      {msg && <p className="mt-3 text-xs text-arcyan">{msg}</p>}

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {rows.length === 0 && (
          <p className="text-xs text-white/40">Inventory kosong di kategori ini.</p>
        )}
        {rows.map(({ itemId, qty, def }) => (
          <GlassPanel key={itemId} className="flex items-center justify-between p-4">
            <div>
              <p className="font-display text-sm font-bold uppercase tracking-wider">
                {def!.name} <span className="text-white/40">×{qty}</span>
              </p>
              <p
                className="text-[10px] uppercase tracking-widest"
                style={{ color: RARITY_COLOR[def!.rarity] }}
              >
                {def!.category} · {def!.rarity}
              </p>
              <p className="mt-1 max-w-[16rem] text-[10px] leading-relaxed text-white/45">
                {def!.description}
              </p>
            </div>
            <div className="flex flex-col gap-2">
              <EmberButton variant="ghost" className="px-3 py-1.5 text-[10px]" onClick={() => useItem(itemId)}>
                Use
              </EmberButton>
              <EmberButton variant="danger" className="px-3 py-1.5 text-[10px]" onClick={() => dropItem(itemId)}>
                Drop
              </EmberButton>
            </div>
          </GlassPanel>
        ))}
      </div>

      <p className="mt-6 text-[10px] uppercase tracking-widest text-white/30">
        Item lain tersedia: {ITEMS.filter((i) => !inv.some((e) => e.itemId === i.id)).map((i) => i.name).join(", ") || "—"}
      </p>
    </PageShell>
  );
}
