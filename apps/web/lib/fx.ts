"use client";

/**
 * Canvas FX layer rendered above the camera feed:
 * muzzle flash, tracers, hit markers, damage numbers, digital crack
 * overlay (screen-damage illusion — pure pixels, nothing physical).
 */

interface Particle {
  kind: "flash" | "tracer" | "hitmark" | "dmgnum" | "spark";
  x: number;
  y: number;
  vx?: number;
  vy?: number;
  life: number;
  maxLife: number;
  text?: string;
  color?: string;
}

export class FxLayer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private parts: Particle[] = [];
  private raf = 0;
  private cracks: { x: number; y: number; r: number; until: number }[] = [];
  private damageFlashUntil = 0;
  private running = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
  }

  resize() {
    this.canvas.width = this.canvas.clientWidth * devicePixelRatio;
    this.canvas.height = this.canvas.clientHeight * devicePixelRatio;
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.resize();
    const loop = () => {
      if (!this.running) return;
      this.render();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.parts = [];
    this.cracks = [];
  }

  private px(x: number) { return x * this.canvas.width; }
  private py(y: number) { return y * this.canvas.height; }

  muzzleFlash() {
    this.parts.push({ kind: "flash", x: 0.5, y: 0.5, life: 0, maxLife: 90 });
    for (let i = 0; i < 6; i++) {
      this.parts.push({
        kind: "spark",
        x: 0.5,
        y: 0.5,
        vx: (Math.random() - 0.5) * 0.01,
        vy: (Math.random() - 0.5) * 0.01 - 0.006,
        life: 0,
        maxLife: 300 + Math.random() * 200,
      });
    }
  }

  tracerTo(nx: number, ny: number) {
    this.parts.push({ kind: "tracer", x: 0.5, y: 0.5, vx: nx, vy: ny, life: 0, maxLife: 140 });
  }

  hitMarker(nx: number, ny: number, killed: boolean) {
    this.parts.push({
      kind: "hitmark", x: nx, y: ny, life: 0, maxLife: 450,
      color: killed ? "#ff2d2d" : "#ffdd55",
    });
  }

  damageNumber(nx: number, ny: number, dmg: number) {
    this.parts.push({
      kind: "dmgnum", x: nx, y: ny, vy: -0.0016, life: 0, maxLife: 800,
      text: `-${dmg}`, color: "#ff7733",
    });
  }

  /** digital "bullet hole" on the victim's own view */
  crack(nx: number, ny: number) {
    this.cracks.push({ x: nx, y: ny, r: 0.06 + Math.random() * 0.05, until: performance.now() + 1400 });
    this.damageFlashUntil = performance.now() + 220;
  }

  damageFlash() {
    this.damageFlashUntil = performance.now() + 200;
  }

  private render() {
    const { ctx, canvas } = this;
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    const now = performance.now();

    // red vignette when hit
    if (now < this.damageFlashUntil) {
      const a = (this.damageFlashUntil - now) / 220;
      const grad = ctx.createRadialGradient(w / 2, h / 2, h * 0.25, w / 2, h / 2, h * 0.75);
      grad.addColorStop(0, "rgba(255,40,40,0)");
      grad.addColorStop(1, `rgba(255,30,30,${0.45 * a})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    // cracks
    for (const c of this.cracks) {
      if (now > c.until) continue;
      const a = Math.min(1, (c.until - now) / 500);
      const cx = this.px(c.x), cy = this.py(c.y), r = this.px(c.r);
      ctx.strokeStyle = `rgba(200,240,255,${0.85 * a})`;
      ctx.lineWidth = 1.5 * devicePixelRatio;
      for (let i = 0; i < 7; i++) {
        const ang = (i / 7) * Math.PI * 2 + c.x * 10;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r * 0.7);
        ctx.stroke();
      }
      ctx.fillStyle = `rgba(180,230,255,${0.5 * a})`;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }
    this.cracks = this.cracks.filter((c) => now <= c.until);

    // particles
    this.parts = this.parts.filter((p) => p.life < p.maxLife);
    for (const p of this.parts) {
      const t = p.life / p.maxLife;
      const alpha = 1 - t;
      if (p.kind === "flash") {
        const r = this.px(0.05) * (1 + t * 2);
        const g = ctx.createRadialGradient(this.px(p.x), this.py(p.y), 0, this.px(p.x), this.py(p.y), r);
        g.addColorStop(0, `rgba(255,220,150,${0.9 * alpha})`);
        g.addColorStop(0.4, `rgba(255,120,30,${0.6 * alpha})`);
        g.addColorStop(1, "rgba(255,85,0,0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(this.px(p.x), this.py(p.y), r, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === "tracer") {
        ctx.strokeStyle = `rgba(255,200,120,${alpha})`;
        ctx.lineWidth = 2 * devicePixelRatio;
        ctx.beginPath();
        ctx.moveTo(this.px(p.x), this.py(p.y));
        ctx.lineTo(this.px(p.vx!), this.py(p.vy!));
        ctx.stroke();
      } else if (p.kind === "hitmark") {
        const s = this.px(0.016) * (1 + t * 0.4);
        ctx.strokeStyle = p.color ?? "#ffdd55";
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 2.5 * devicePixelRatio;
        const cx = this.px(p.x), cy = this.py(p.y);
        for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          ctx.beginPath();
          ctx.moveTo(cx + dx * s * 0.4, cy + dy * s * 0.4);
          ctx.lineTo(cx + dx * s, cy + dy * s);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      } else if (p.kind === "dmgnum") {
        ctx.font = `700 ${Math.round(this.px(0.022))}px var(--font-rajdhani), sans-serif`;
        ctx.fillStyle = p.color ?? "#ff7733";
        ctx.globalAlpha = alpha;
        ctx.fillText(p.text ?? "", this.px(p.x), this.py(p.y));
        ctx.globalAlpha = 1;
      } else if (p.kind === "spark") {
        p.x += p.vx!; p.y += p.vy!;
        ctx.fillStyle = `rgba(255,180,80,${alpha})`;
        ctx.beginPath();
        ctx.arc(this.px(p.x), this.py(p.y), 2 * devicePixelRatio, 0, Math.PI * 2);
        ctx.fill();
      }
      p.life += 16.7;
    }
  }
}
