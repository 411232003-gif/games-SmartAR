"use client";

import { useState } from "react";
import { PageShell, GlassPanel, EmberButton } from "@/components/ui";
import InviteListener from "@/components/InviteListener";
import { isDevMode } from "@/lib/env";
import { sendInvite } from "@/lib/invites";
import { getActiveRoom } from "@/lib/roomStore";
import { useProfile } from "@/components/useProfile";
import { UserPlus, Users } from "lucide-react";
import { sfx } from "@/lib/audio";

interface Friend {
  name: string;
  status: "online" | "in_match" | "offline";
}

const seed: Friend[] = [
  { name: "NightOwl", status: "online" },
  { name: "GhostLine", status: "in_match" },
  { name: "AshWalker", status: "offline" },
];

export default function FriendsPage() {
  const { profile } = useProfile();
  const [friends, setFriends] = useState<Friend[]>(seed);
  const [name, setName] = useState("");
  const [msg, setMsg] = useState("");

  async function invite(friendName: string) {
    const room = getActiveRoom();
    const s = room?.state as any;
    const ok = await sendInvite(friendName, {
      from: profile?.username ?? "Operator",
      roomCode: s?.roomCode ?? "",
      team: s?.players.get(room!.sessionId)?.team ?? "",
      mode: s?.mode ?? "4v4",
    });
    setMsg(
      ok
        ? `Undangan terkirim ke ${friendName}${s?.roomCode ? ` — arena ${s.roomCode}` : ""}.`
        : room
        ? "Invite gagal terkirim — minta dia join manual pakai kode arena."
        : "Buat/join room dulu supaya undangan membawa kode arena."
    );
    sfx.uiClick();
  }

  function add() {
    const n = name.trim();
    if (!n || friends.some((f) => f.name === n)) return;
    setFriends([...friends, { name: n, status: "offline" }]);
    setName("");
    sfx.uiClick();
  }

  return (
    <PageShell
      title="Squad / Friends"
      subtitle={isDevMode ? "Mode latihan — daftar teman tersimpan di HP ini. Pertemanan online aktif setelah akun tersambung." : "Kelola teman dan undang ke room squad."}
    >
      <div className="flex gap-2">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && add()}
          placeholder="Username teman…"
          className="h-11 flex-1 rounded-xl border border-white/15 bg-black/35 px-4 text-sm outline-none focus:border-ember/60"
        />
        <EmberButton onClick={add} className="px-4">
          <UserPlus size={16} />
        </EmberButton>
      </div>

      <GlassPanel className="mt-4 divide-y divide-white/5 p-0">
        {friends.map((f) => (
          <div key={f.name} className="flex items-center gap-3 px-4 py-3">
            <Users size={15} className="text-white/40" />
            <span className="font-display flex-1 font-bold uppercase tracking-wider">
              {f.name}
            </span>
            <span
              className={`font-display text-[10px] uppercase tracking-widest ${
                f.status === "online"
                  ? "text-emerald-400"
                  : f.status === "in_match"
                  ? "text-ember"
                  : "text-white/30"
              }`}
            >
              {f.status.replace("_", " ")}
            </span>
            {f.status === "online" && (
              <EmberButton
                variant="cyan"
                className="px-3 py-1 text-[10px]"
                onClick={() => invite(f.name)}
              >
                Invite
              </EmberButton>
            )}
          </div>
        ))}
      </GlassPanel>
      {msg && <p className="mt-3 text-xs text-arcyan">{msg}</p>}
      <InviteListener />
    </PageShell>
  );
}
