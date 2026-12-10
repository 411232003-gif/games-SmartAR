"use client";

import { useMemo, useState } from "react";
import {
  WEAPONS,
  ITEMS,
  CATEGORY_LABEL,
  RARITY_COLOR,
  weaponById,
  itemById,
  fireIntervalMs,
  type WeaponCategory,
  type Loadout,
} from "@kasatgas/shared";
import {
  getStoredLoadout,
  storeLoadout,
  getUnlocks,
  addUnlock,
  updateDevProfile,
  getDevProfile,
} from "@/lib/player";
import { PageShell, GlassPanel, EmberButton, StatBar } from "@/components/ui";
import { sfx } from "@/lib/audio";
import { Lock, Check } from "lucide-react";

type Slot = keyof Loadout;
const SLOT_LABEL: Record<Slot, string> = {
  primary: "PRIMARY",
  secondary: "SECONDARY",
  melee: "MELEE",
  utility: "UTILITY",
};

const slotAccepts: Record<Slot, WeaponCategory[] | "item"> = {
  primary: ["assault_rifle", "submachine_gun", "shotgun", "sniper_rifle"],
  secondary: ["pistol"],
  melee: ["melee"],
  utility: "item",
};

export default function ArsenalPage() {
  const [loadout, setLoadout] = useState<Loadout>(() => getStoredLoadout());
  const [slot, setSlot] = useState<Slot>("primary");
  const [cat, setCat] = useState<WeaponCategory | "item">("assault_rifle");
  const [selected, setSelected] = useState(WEAPONS[0].id);
  const [unlocks, setUnlocks] = useState<string[]>(() => getUnlocks());
  const [coins, setCoins] = useState(() => getDevProfile()?.coins ?? 0);

  const accepts = slotAccepts[slot];

  const visibleWeapons = useMemo(
    () =>
      accepts === "item"
        ? []
        : WEAPONS.filter((w) => accepts.includes(w.category) && (cat === "item" || w.category === cat)),
    [accepts, cat]
  );
  const visibleItems = accepts === "item" ? ITEMS : [];

  const selWeapon = weaponById(selected);
  const selItem = itemById(selected);
  const unlocked = (id: string) =>
    weaponById(id)?.unlockedByDefault || unlocks.includes(id);

  function pick(id: string) {
    setSelected(id);
    sfx.uiClick();
  }

  function equip() {
    const next = { ...loadout, [slot]: selected };
    setLoadout(next);
    storeLoadout(next);
    sfx.pickup();
  }

  function unlock() {
    const w = weaponById(selected);
    if (!w?.unlockCost || coins < w.unlockCost) return;
    addUnlock(w.id);
    setUnlocks(getUnlocks());
    const c = coins - w.unlockCost;
    setCoins(c);
    updateDevProfile({ coins: c });
    sfx.kill();
  }

  const equippedId = loadout[slot];

  return (
    <PageShell title="Weapon Arsenal" subtitle="Pilih senjata andalanmu sebelum turun ke arena. Statistiknya menentukan damage di match.">
      {/* slot tabs */}
      <div className="grid grid-cols-4 gap-2">
        {(Object.keys(SLOT_LABEL) as Slot[]).map((s) => (
          <button
            key={s}
            onClick={() => {
              setSlot(s);
              const acc = slotAccepts[s];
              setCat(acc === "item" ? "item" : acc[0]);
            }}
            className={`font-display rounded-lg border px-2 py-2 text-[10px] font-bold tracking-[0.2em] transition-colors ${
              slot === s
                ? "border-ember/70 bg-ember/15 text-ember"
                : "border-white/10 text-white/50 hover:border-white/30"
            }`}
          >
            {SLOT_LABEL[s]}
            <span className="mt-0.5 block truncate text-[9px] font-normal normal-case tracking-normal text-white/40">
              {weaponById(loadout[s])?.name ?? itemById(loadout[s])?.name ?? "—"}
            </span>
          </button>
        ))}
      </div>

      {/* category pills */}
      {accepts !== "item" && (
        <div className="mt-3 flex flex-wrap gap-2">
          {(accepts as WeaponCategory[]).map((c) => (
            <button
              key={c}
              onClick={() => setCat(c)}
              className={`font-display rounded-full border px-3 py-1 text-[10px] uppercase tracking-widest transition-colors ${
                cat === c ? "border-ember/70 text-ember" : "border-white/15 text-white/45"
              }`}
            >
              {CATEGORY_LABEL[c]}
            </button>
          ))}
        </div>
      )}

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {/* list */}
        <div className="flex flex-col gap-2">
          {(accepts === "item" ? visibleItems.map((i) => i.id) : visibleWeapons.map((w) => w.id)).map(
            (id) => {
              const w = weaponById(id);
              const it = itemById(id);
              const isLocked = w ? !unlocked(id) : false;
              const active = equippedId === id;
              return (
                <button
                  key={id}
                  onClick={() => pick(id)}
                  className={`glass flex items-center justify-between rounded-xl px-4 py-3 text-left transition-colors ${
                    selected === id ? "glass-ember" : "hover:border-white/25"
                  }`}
                >
                  <div>
                    <p className="font-display text-sm font-bold uppercase tracking-wider">
                      {w?.name ?? it?.name}
                    </p>
                    <p className="text-[10px] uppercase tracking-widest" style={{ color: RARITY_COLOR[w?.rarity ?? it?.rarity ?? "common"] }}>
                      {w ? CATEGORY_LABEL[w.category] : it?.category} · {w?.rarity ?? it?.rarity}
                    </p>
                  </div>
                  {active ? (
                    <Check size={16} className="text-ember" />
                  ) : isLocked ? (
                    <Lock size={15} className="text-white/35" />
                  ) : null}
                </button>
              );
            }
          )}
        </div>

        {/* detail */}
        <GlassPanel ember className="p-5">
          {selWeapon ? (
            <>
              <div className="flex items-start justify-between">
                <div>
                  <h2 className="font-display text-xl font-bold uppercase tracking-wider">
                    {selWeapon.name}
                  </h2>
                  <p className="text-[10px] uppercase tracking-[0.25em]" style={{ color: RARITY_COLOR[selWeapon.rarity] }}>
                    {CATEGORY_LABEL[selWeapon.category]} · {selWeapon.rarity}
                  </p>
                </div>
                {/* stylized weapon glyph */}
                <div className="font-display rounded-lg border border-white/10 bg-black/40 px-3 py-2 text-2xl text-ember">
                  {selWeapon.category === "melee" ? "⟐" : "▬▶"}
                </div>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-white/55">{selWeapon.description}</p>
              <div className="mt-4 flex flex-col gap-2">
                <StatBar label="Damage" value={selWeapon.damage * selWeapon.pellets} max={100} color="#ff5500" />
                <StatBar label="Fire Rate" value={selWeapon.rpm} max={900} color="#ffaa33" />
                <StatBar label="Accuracy" value={Math.round(selWeapon.accuracy * 100)} color="#22d3ee" />
                <StatBar label="Range" value={selWeapon.rangeMeters} max={80} color="#34d399" />
              </div>
              <div className="font-display mt-4 grid grid-cols-3 gap-2 text-center text-[10px] uppercase tracking-widest text-white/50">
                <div className="rounded-lg border border-white/10 py-2">
                  MAG<p className="text-sm font-bold text-white">{selWeapon.magazine || "∞"}</p>
                </div>
                <div className="rounded-lg border border-white/10 py-2">
                  RELOAD<p className="text-sm font-bold text-white">{(selWeapon.reloadMs / 1000).toFixed(1)}s</p>
                </div>
                <div className="rounded-lg border border-white/10 py-2">
                  INTERVAL<p className="text-sm font-bold text-white">{selWeapon.rpm ? `${fireIntervalMs(selWeapon)}ms` : "—"}</p>
                </div>
              </div>
              <div className="mt-5">
                {unlocked(selWeapon.id) ? (
                  <EmberButton
                    onClick={equip}
                    disabled={equippedId === selWeapon.id}
                    className="w-full"
                  >
                    {equippedId === selWeapon.id ? "Terpasang" : `Equip ke ${SLOT_LABEL[slot]}`}
                  </EmberButton>
                ) : (
                  <EmberButton
                    variant="cyan"
                    onClick={unlock}
                    disabled={!selWeapon.unlockCost || coins < selWeapon.unlockCost}
                    className="w-full"
                  >
                    Unlock — {selWeapon.unlockCost} coins ({coins} dimiliki)
                  </EmberButton>
                )}
              </div>
            </>
          ) : selItem ? (
            <>
              <h2 className="font-display text-xl font-bold uppercase tracking-wider">{selItem.name}</h2>
              <p className="text-[10px] uppercase tracking-[0.25em]" style={{ color: RARITY_COLOR[selItem.rarity] }}>
                {selItem.category} · {selItem.rarity}
              </p>
              <p className="mt-3 text-xs leading-relaxed text-white/55">{selItem.description}</p>
              <div className="mt-5">
                <EmberButton onClick={equip} disabled={equippedId === selItem.id} className="w-full">
                  {equippedId === selItem.id ? "Terpasang" : "Equip ke UTILITY"}
                </EmberButton>
              </div>
            </>
          ) : null}
        </GlassPanel>
      </div>
    </PageShell>
  );
}
