import { ImageResponse } from "next/og";

// iOS ignores manifest.webmanifest — home-screen icons must be PNG via
// <link rel="apple-touch-icon">. Next auto-links app/apple-icon.* for us.
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          background: "#050607",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            width: 110,
            height: 110,
            gap: 8,
          }}
        >
          <div style={{ width: 51, height: 51, background: "#ff5500", borderRadius: 9 }} />
          <div style={{ width: 51, height: 51, background: "#ff5500", opacity: 0.65, borderRadius: 9 }} />
          <div style={{ width: 51, height: 51, background: "#ff5500", opacity: 0.65, borderRadius: 9 }} />
          <div
            style={{
              width: 51,
              height: 51,
              background: "#ff5500",
              opacity: 0.9,
              borderRadius: 9,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <div style={{ width: 14, height: 14, background: "#fff", borderRadius: 7 }} />
          </div>
        </div>
      </div>
    ),
    size
  );
}
