import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "oklch(var(--color-paper) / <alpha-value>)",
        "paper-2": "oklch(var(--color-paper-2) / <alpha-value>)",
        "paper-3": "oklch(var(--color-paper-3) / <alpha-value>)",
        surface: "oklch(var(--color-surface) / <alpha-value>)",
        "surface-2": "oklch(var(--color-surface-2) / <alpha-value>)",
        ink: "oklch(var(--color-ink) / <alpha-value>)",
        "ink-2": "oklch(var(--color-ink-2) / <alpha-value>)",
        muted: "oklch(var(--color-muted) / <alpha-value>)",
        "muted-2": "oklch(var(--color-muted-2) / <alpha-value>)",
        rule: "oklch(var(--color-rule) / <alpha-value>)",
        "rule-2": "oklch(var(--color-rule-2) / <alpha-value>)",
        accent: "oklch(var(--color-accent) / <alpha-value>)",
        "accent-strong": "oklch(var(--color-accent-strong) / <alpha-value>)",
        "accent-soft": "oklch(var(--color-accent-soft) / <alpha-value>)",
        "accent-ink": "oklch(var(--color-accent-ink) / <alpha-value>)",
        navy: "oklch(var(--color-navy) / <alpha-value>)",
        "navy-2": "oklch(var(--color-navy-2) / <alpha-value>)",
        focus: "oklch(var(--color-focus) / <alpha-value>)",
        success: "oklch(var(--color-success) / <alpha-value>)",
        warning: "oklch(var(--color-warning) / <alpha-value>)",
        error: "oklch(var(--color-error) / <alpha-value>)",
      },
      fontFamily: {
        sans: ["var(--font-body)", "sans-serif"],
        display: ["var(--font-display)", "serif"],
        mono: ["var(--font-mono)", "monospace"],
      },
      boxShadow: {
        xs: "var(--shadow-xs)",
        soft: "var(--shadow-soft)",
        card: "var(--shadow-card)",
        pop: "var(--shadow-pop)",
        accent: "var(--shadow-accent)",
      },
      keyframes: {
        float: {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-14px)" },
        },
        reveal: {
          "0%": { opacity: "0", transform: "translateY(8px)" },
          "100%": { opacity: "1", transform: "translateY(0px)" },
        },
      },
      animation: {
        float: "float 14s ease-in-out infinite",
        "float-slow": "float 22s ease-in-out infinite",
        reveal: "reveal 0.5s ease-out both",
      },
    },
  },
  plugins: [],
};

export default config;
