import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: "#141413",
        "on-primary": "#FFFFFF",
        surface: "#FAF8F5",
        "on-surface": "#141413",
        "surface-card": "#FFFFFF",
        "on-surface-card": "#141413",
        "on-surface-muted": "#6B6862",
        "surface-subtle": "#F3F1EC",
        "on-surface-subtle": "#44403C",
        outline: "#E8E4DC",
        recording: "#D9381E",
        "on-recording": "#FFFFFF",
        "tag-action": "#FEF3C7",
        "on-tag-action": "#92400E",
        "tag-idea": "#DCFCE7",
        "on-tag-idea": "#166534",
        "tag-reading": "#E0E7FF",
        "on-tag-reading": "#3730A3",
        "tag-personal": "#F3F1EC",
        "on-tag-personal": "#44403C",
      },
      borderRadius: {
        sm: "8px",
        md: "12px",
        card: "14px",
        lg: "16px",
        sheet: "24px",
        full: "9999px",
      },
      spacing: {
        xs: "4px",
        sm: "8px",
        md: "12px",
        lg: "16px",
        xl: "20px",
        "2xl": "24px",
        "3xl": "32px",
      },
      fontFamily: {
        headline: ['"Plus Jakarta Sans"', "system-ui", "sans-serif"],
        title: ['"Plus Jakarta Sans"', "system-ui", "sans-serif"],
        body: ['"Inter"', "system-ui", "sans-serif"],
        label: ['"Plus Jakarta Sans"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "monospace"],
      },
      fontSize: {
        "headline-lg": [
          "22px",
          { lineHeight: "28px", letterSpacing: "-0.02em", fontWeight: "700" },
        ],
        "headline-md": [
          "18px",
          { lineHeight: "24px", letterSpacing: "-0.02em", fontWeight: "600" },
        ],
        "title-md": [
          "15px",
          { lineHeight: "21px", letterSpacing: "-0.015em", fontWeight: "600" },
        ],
        "body-md": [
          "15px",
          { lineHeight: "24px", letterSpacing: "0px", fontWeight: "400" },
        ],
        "body-sm": [
          "13px",
          { lineHeight: "20px", letterSpacing: "0px", fontWeight: "400" },
        ],
        "label-md": [
          "13px",
          { lineHeight: "18px", letterSpacing: "-0.01em", fontWeight: "500" },
        ],
        "mono-xs": [
          "11px",
          { lineHeight: "16px", letterSpacing: "0.04em", fontWeight: "500" },
        ],
      },
      transitionDuration: {
        "state-change": "100ms",
        "sheet-enter": "250ms",
        "sheet-exit": "150ms",
      },
      transitionTimingFunction: {
        "state-change": "ease-out",
        "sheet-enter": "cubic-bezier(0.2, 0, 0, 1)",
        "sheet-exit": "cubic-bezier(0.3, 0, 1, 1)",
      },
    },
  },
  plugins: [],
};

export default config;
