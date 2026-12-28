import { ImageResponse } from "next/og";

export const runtime = "edge";

export const alt = "Sutra — Zero-Friction AI Notes powered by Sarvam AI";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#FAF8F5",
          color: "#141413",
          padding: "72px 84px",
          border: "16px solid #FAF8F5",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
            <div
              style={{
                width: "22px",
                height: "22px",
                borderRadius: "9999px",
                backgroundColor: "#D9381E",
              }}
            />
            <span style={{ fontSize: "38px", fontWeight: 700, letterSpacing: "-0.03em" }}>
              Sutra
            </span>
          </div>
          <span
            style={{
              fontSize: "20px",
              letterSpacing: "0.08em",
              textTransform: "uppercase",
              color: "#6B6862",
            }}
          >
            Powered by Sarvam AI
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "22px", maxWidth: "920px" }}>
          <div
            style={{
              fontSize: "68px",
              fontWeight: 700,
              lineHeight: 1.06,
              letterSpacing: "-0.035em",
            }}
          >
            Zero-friction AI notes. No folders, no login.
          </div>
          <div
            style={{
              fontSize: "30px",
              lineHeight: 1.38,
              color: "#6B6862",
            }}
          >
            Speak in English, Hindi, or Hinglish, scan notes or labels, and let Sutra clean, tag, and remember everything locally.
          </div>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
          {["Voice · 22 Indic", "Smart Scan", "3-Tier Memory", "Local-First PWA"].map((pill) => (
            <div
              key={pill}
              style={{
                display: "flex",
                padding: "12px 24px",
                borderRadius: "9999px",
                backgroundColor: "#FFFFFF",
                border: "2px solid #E8E4DC",
                fontSize: "21px",
                color: "#44403C",
              }}
            >
              {pill}
            </div>
          ))}
        </div>
      </div>
    ),
    {
      ...size,
    }
  );
}
