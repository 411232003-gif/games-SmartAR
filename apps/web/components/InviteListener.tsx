"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { Swords, X, Check } from "lucide-react";
import { subscribeInvites, type InvitePayload } from "@/lib/invites";
import { useProfile } from "./useProfile";
import { sfx } from "@/lib/audio";

/** Global invite toast — mount once inside lobby/app pages. */
export default function InviteListener() {
  const { profile } = useProfile();
  const router = useRouter();
  const [invite, setInvite] = useState<InvitePayload | null>(null);

  useEffect(() => {
    if (!profile?.username) return;
    return subscribeInvites(profile.username, (p) => {
      setInvite(p);
      sfx.zoneWarn();
    });
  }, [profile?.username]);

  return (
    <AnimatePresence>
      {invite && (
        <motion.div
          initial={{ y: 80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 80, opacity: 0 }}
          className="glass glass-ember fixed bottom-20 left-1/2 z-50 w-[92%] max-w-sm -translate-x-1/2 rounded-2xl p-4"
        >
          <div className="flex items-center gap-3">
            <Swords className="text-ember" size={22} />
            <div className="flex-1">
              <p className="font-display text-sm font-bold uppercase tracking-wider">
                {invite.from} mengundangmu!
              </p>
              <p className="text-[10px] text-white/50">
                Arena {invite.roomCode} · Team {invite.team} · {invite.mode}
              </p>
            </div>
          </div>
          <div className="mt-3 flex gap-2">
            <button
              onClick={() => {
                setInvite(null);
                router.push(`/play?code=${invite.roomCode}&team=${invite.team}`);
              }}
              className="font-display flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-ember/70 bg-ember/15 py-2 text-xs font-bold uppercase tracking-widest text-[#ffcfad] hover:bg-ember hover:text-black"
            >
              <Check size={13} /> Gabung
            </button>
            <button
              onClick={() => setInvite(null)}
              className="font-display flex-1 rounded-lg border border-white/15 py-2 text-xs font-bold uppercase tracking-widest text-white/50 hover:text-danger"
            >
              <X size={13} className="mx-auto" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
