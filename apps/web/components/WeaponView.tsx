"use client";

import { useEffect, useState } from "react";

/**
 * First-person weapon viewmodel — gun + hands overlay at the bottom of the
 * camera view, with recoil kick and muzzle flash driven by `fireTick`,
 * and a reload dip while `reloading`.
 */

type Shape = "rifle" | "pistol" | "knife";

function shapeFor(category?: string): Shape {
  if (category === "pistol") return "pistol";
  if (category === "melee") return "knife";
  return "rifle";
}

export default function WeaponView({
  category,
  fireTick,
  reloading,
  flip,
}: {
  category?: string;
  fireTick: number;
  reloading?: boolean;
  /** mirror to the left side (left-hand fire layout) */
  flip?: boolean;
}) {
  const [flash, setFlash] = useState(0);

  useEffect(() => {
    if (!fireTick) return;
    setFlash(fireTick);
    const t = setTimeout(() => setFlash(0), 110);
    return () => clearTimeout(t);
  }, [fireTick]);

  const shape = shapeFor(category);
  const firing = flash !== 0;

  return (
    <div
      className={`pointer-events-none absolute bottom-[16%] z-[15] w-[38vw] max-w-[280px] min-w-[170px] ${
        flip ? "left-[8%] -scale-x-100" : "right-[14%]"
      }`}
      style={{
        transform: firing
          ? `translateY(10px) rotate(-3deg)${flip ? " scaleX(-1)" : ""}`
          : reloading
            ? `translateY(40px) rotate(18deg)${flip ? " scaleX(-1)" : ""}`
            : flip
              ? "scaleX(-1)"
              : "none",
        transition: firing ? "transform .05s" : "transform .28s ease-out",
        filter: "drop-shadow(0 6px 14px rgba(0,0,0,.65))",
      }}
    >
      {shape === "pistol" ? (
        <Pistol firing={firing} />
      ) : shape === "knife" ? (
        <Knife firing={firing} />
      ) : (
        <Rifle firing={firing} />
      )}
    </div>
  );
}

const BODY = "#22262f";
const BODY_HI = "#3a4150";
const EDGE = "#10131a";
const GLOVE = "#2d3340";
const GLOVE_HI = "#454e63";
const ACCENT = "#ff5500";

function MuzzleFlash({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <polygon
        points="0,-14 4,-4 16,-6 6,1 12,10 2,5 -2,16 -4,5 -14,8 -6,0 -16,-5 -4,-4"
        fill="#ffd76a"
      />
      <polygon
        points="0,-8 2,-2 8,-3 3,1 6,5 1,3 -1,8 -2,3 -7,4 -3,0 -8,-2 -2,-2"
        fill="#ff9500"
      />
    </g>
  );
}

function Rifle({ firing }: { firing: boolean }) {
  return (
    <svg viewBox="0 0 240 150" className="w-full">
      {/* muzzle flash at barrel tip */}
      {firing && <MuzzleFlash x={236} y={70} />}

      {/* stock */}
      <polygon points="6,92 52,78 56,96 18,116" fill={BODY} stroke={EDGE} strokeWidth="2" />
      {/* receiver */}
      <rect x="50" y="70" width="88" height="26" rx="4" fill={BODY} stroke={EDGE} strokeWidth="2" />
      <rect x="56" y="74" width="76" height="6" rx="2" fill={BODY_HI} />
      {/* picatinny rail */}
      {Array.from({ length: 9 }).map((_, i) => (
        <rect key={i} x={56 + i * 8.5} y="64" width="5" height="6" rx="1" fill={BODY_HI} />
      ))}
      {/* rear sight */}
      <rect x="70" y="54" width="12" height="12" rx="2" fill={BODY} stroke={EDGE} strokeWidth="1.5" />
      {/* handguard */}
      <rect x="138" y="72" width="58" height="18" rx="3" fill={BODY} stroke={EDGE} strokeWidth="2" />
      {Array.from({ length: 6 }).map((_, i) => (
        <rect key={i} x={143 + i * 9} y="76" width="4" height="10" rx="1" fill={BODY_HI} />
      ))}
      {/* front sight */}
      <rect x="184" y="60" width="5" height="13" rx="1" fill={BODY} stroke={EDGE} strokeWidth="1.5" />
      {/* barrel + muzzle */}
      <rect x="196" y="76" width="36" height="8" rx="2" fill={EDGE} />
      <rect x="230" y="72" width="9" height="16" rx="2" fill={BODY} stroke={EDGE} strokeWidth="1.5" />
      {/* magazine */}
      <polygon points="88,96 112,96 106,132 92,132" fill={BODY} stroke={EDGE} strokeWidth="2" />
      <line x1="94" y1="104" x2="106" y2="104" stroke={BODY_HI} strokeWidth="2" />
      {/* trigger + guard */}
      <path d="M74 96 Q76 108 84 106 Q80 100 80 96 Z" fill={EDGE} />
      <path d="M72 96 Q72 112 88 110" fill="none" stroke={EDGE} strokeWidth="3" />
      {/* charging handle ember accent */}
      <rect x="118" y="74" width="10" height="4" rx="1" fill={ACCENT} />

      {/* rear hand on grip */}
      <ellipse cx="66" cy="112" rx="15" ry="17" fill={GLOVE} stroke={EDGE} strokeWidth="2" />
      <ellipse cx="66" cy="110" rx="10" ry="11" fill={GLOVE_HI} opacity="0.5" />
      {/* wrist/forearm going off-frame */}
      <path d="M52 122 Q40 138 30 150 L66 150 Q74 134 78 122 Z" fill={GLOVE} stroke={EDGE} strokeWidth="2" />
      {/* front hand gripping handguard */}
      <ellipse cx="160" cy="96" rx="14" ry="13" fill={GLOVE} stroke={EDGE} strokeWidth="2" />
      {Array.from({ length: 3 }).map((_, i) => (
        <rect key={i} x={151 + i * 7} y="90" width="5" height="14" rx="2" fill={GLOVE_HI} />
      ))}
      <path d="M150 104 Q146 124 140 140 L178 150 L186 120 Q176 108 168 104 Z" fill={GLOVE} stroke={EDGE} strokeWidth="2" />
    </svg>
  );
}

function Pistol({ firing }: { firing: boolean }) {
  return (
    <svg viewBox="0 0 240 150" className="w-full">
      {firing && <MuzzleFlash x={212} y={66} scale={0.8} />}

      {/* slide */}
      <rect x="108" y="58" width="104" height="22" rx="4" fill={BODY} stroke={EDGE} strokeWidth="2" />
      <rect x="116" y="62" width="80" height="5" rx="2" fill={BODY_HI} />
      {/* barrel tip */}
      <rect x="208" y="64" width="8" height="10" rx="1" fill={EDGE} />
      {/* front sight */}
      <rect x="198" y="50" width="5" height="9" rx="1" fill={BODY} stroke={EDGE} strokeWidth="1.5" />
      {/* rear sight */}
      <rect x="112" y="50" width="10" height="9" rx="1" fill={BODY} stroke={EDGE} strokeWidth="1.5" />
      {/* frame */}
      <rect x="110" y="80" width="88" height="16" rx="3" fill={BODY} stroke={EDGE} strokeWidth="2" />
      {/* trigger guard + trigger */}
      <path d="M128 96 Q128 110 140 108 Q134 102 134 96 Z" fill={EDGE} />
      {/* grip */}
      <polygon points="112,96 150,96 142,140 102,140" fill={BODY} stroke={EDGE} strokeWidth="2" />
      <line x1="112" y1="106" x2="144" y2="106" stroke={BODY_HI} strokeWidth="2" />
      <line x1="110" y1="116" x2="142" y2="116" stroke={BODY_HI} strokeWidth="2" />
      <rect x="120" y="84" width="8" height="4" rx="1" fill={ACCENT} />

      {/* hand wrapping grip */}
      <ellipse cx="126" cy="118" rx="19" ry="20" fill={GLOVE} stroke={EDGE} strokeWidth="2" />
      {Array.from({ length: 3 }).map((_, i) => (
        <path
          key={i}
          d={`M${106 + i * 2} ${106 + i * 9} Q126 ${112 + i * 9} 146 ${104 + i * 9}`}
          fill="none"
          stroke={GLOVE_HI}
          strokeWidth="6"
          strokeLinecap="round"
        />
      ))}
      {/* wrist off-frame */}
      <path d="M108 134 Q104 144 100 150 L152 150 Q150 140 148 132 Z" fill={GLOVE} stroke={EDGE} strokeWidth="2" />
      {/* thumb over */}
      <ellipse cx="142" cy="100" rx="9" ry="6" fill={GLOVE_HI} transform="rotate(-20 142 100)" />
    </svg>
  );
}

function Knife({ firing }: { firing: boolean }) {
  return (
    <svg viewBox="0 0 240 150" className="w-full">
      {/* swing arc on attack */}
      {firing && (
        <path
          d="M60 30 Q150 20 210 60"
          fill="none"
          stroke={ACCENT}
          strokeWidth="4"
          strokeLinecap="round"
          opacity="0.7"
        />
      )}

      {/* blade */}
      <polygon
        points="118,74 236,44 240,52 128,88"
        fill="#b9c2d4"
        stroke={EDGE}
        strokeWidth="2"
      />
      <polygon points="128,80 232,52 128,86" fill="#8e99ad" />
      {/* guard */}
      <rect x="104" y="66" width="10" height="30" rx="2" fill={BODY} stroke={EDGE} strokeWidth="2" />
      {/* handle */}
      <rect x="70" y="72" width="36" height="18" rx="6" fill={BODY} stroke={EDGE} strokeWidth="2" />
      {Array.from({ length: 4 }).map((_, i) => (
        <rect key={i} x={74 + i * 8} y="74" width="3" height="14" rx="1" fill={BODY_HI} />
      ))}
      <rect x="66" y="76" width="6" height="10" rx="2" fill={ACCENT} />

      {/* fist on handle */}
      <ellipse cx="78" cy="88" rx="18" ry="17" fill={GLOVE} stroke={EDGE} strokeWidth="2" />
      {Array.from({ length: 3 }).map((_, i) => (
        <ellipse key={i} cx={66 + i * 11} cy="80" rx="6" ry="7" fill={GLOVE_HI} />
      ))}
      {/* wrist off-frame */}
      <path d="M62 100 Q56 122 52 140 L100 150 Q102 128 100 104 Z" fill={GLOVE} stroke={EDGE} strokeWidth="2" />
    </svg>
  );
}
