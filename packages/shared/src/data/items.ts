import type { ItemDef } from "../types";

/** Consumables / gear catalog. Effects are resolved server-side. */
export const ITEMS: ItemDef[] = [
  {
    id: "medkit-s",
    name: "Field Medkit",
    category: "medkit",
    rarity: "common",
    description: "Memulihkan 35 HP. Butuh 3 detik channeling.",
    effect: { healHp: 35 },
    stackable: true,
  },
  {
    id: "medkit-l",
    name: "Trauma Kit",
    category: "medkit",
    rarity: "rare",
    description: "Memulihkan 75 HP. Item langka — simpan untuk momen kritis.",
    effect: { healHp: 75 },
    stackable: true,
  },
  {
    id: "armor-plate",
    name: "Armor Plate",
    category: "armor",
    rarity: "uncommon",
    description: "Menambah 50 armor (maks 100). Armor menyerap 60% damage.",
    effect: { addArmor: 50 },
    stackable: true,
  },
  {
    id: "ammo-box",
    name: "Ammo Cache",
    category: "ammo",
    rarity: "common",
    description: "Isi ulang 60 peluru cadangan untuk senjata aktif.",
    effect: { ammoAmount: 60 },
    stackable: true,
  },
  {
    id: "scan-pulse",
    name: "Scan Pulse",
    category: "utility",
    rarity: "epic",
    description:
      "Sekali pakai: menampilkan arah musuh terdekat di radar selama 8 detik.",
    stackable: true,
  },
];

export const itemById = (id: string) => ITEMS.find((i) => i.id === id);
