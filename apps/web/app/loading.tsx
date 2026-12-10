export default function Loading() {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-void">
      {/* vertical ember beam — from the loading art direction */}
      <div className="beam-v absolute left-1/2 top-0 h-full w-[2px] -translate-x-1/2 animate-flicker" />
      <div className="beam-h absolute bottom-[18%] left-1/2 h-px w-[70%] -translate-x-1/2 opacity-70" />
      <div className="absolute bottom-[10%] left-1/2 h-40 w-[30rem] -translate-x-1/2 rounded-full bg-ember/20 blur-[100px]" />

      <div className="glass glass-ember relative z-10 w-64 rounded-2xl p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="h-3 w-3 animate-pulse-ember rounded-full bg-ember" />
            <span className="font-display text-[10px] uppercase tracking-[0.3em] text-white/60">
              Deploying
            </span>
          </div>
          <span className="font-display text-xl font-bold text-ember">…</span>
        </div>
        <div className="mt-4 h-1 overflow-hidden rounded-full bg-white/10">
          <div className="h-full w-1/2 animate-[scanX_1.2s_ease-in-out_infinite] rounded-full bg-ember shadow-ember" />
        </div>
      </div>

      <style>{`@keyframes scanX{0%{transform:translateX(-100%)}100%{transform:translateX(400%)}}`}</style>
    </div>
  );
}
