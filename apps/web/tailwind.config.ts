import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        void: "#050607",
        charcoal: "#0b0d0f",
        panel: "rgba(12,14,16,0.55)",
        ember: {
          DEFAULT: "#ff5500",
          bright: "#ff7733",
          dim: "#cc4400",
        },
        arcyan: {
          DEFAULT: "#22d3ee",
          dim: "#0e7490",
        },
        danger: "#ff2d2d",
      },
      fontFamily: {
        display: ["var(--font-rajdhani)", "sans-serif"],
        body: ["var(--font-inter)", "sans-serif"],
      },
      boxShadow: {
        ember: "0 0 24px rgba(255,85,0,0.35), inset 0 0 16px rgba(255,85,0,0.18)",
        cyan: "0 0 24px rgba(34,211,238,0.25), inset 0 0 12px rgba(34,211,238,0.12)",
        glass: "0 25px 80px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.10)",
      },
      animation: {
        "pulse-ember": "pulseEmber 2.4s ease-in-out infinite",
        "scan-line": "scanLine 3s linear infinite",
        flicker: "flicker 4s linear infinite",
      },
      keyframes: {
        pulseEmber: {
          "0%,100%": { opacity: "1", boxShadow: "0 0 24px rgba(255,85,0,.35)" },
          "50%": { opacity: ".75", boxShadow: "0 0 40px rgba(255,85,0,.55)" },
        },
        scanLine: {
          "0%": { transform: "translateY(-100%)" },
          "100%": { transform: "translateY(400%)" },
        },
        flicker: {
          "0%,100%": { opacity: "1" },
          "41%": { opacity: "1" },
          "42%": { opacity: ".6" },
          "43%": { opacity: "1" },
          "78%": { opacity: "1" },
          "79%": { opacity: ".7" },
          "80%": { opacity: "1" },
        },
      },
    },
  },
  plugins: [],
};
export default config;
