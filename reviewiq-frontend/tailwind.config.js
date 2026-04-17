/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        navy: "#0a0e1a",
        surface: "#111827",
        card: "#1a2235",
        accent: "#00d4ff",
        warning: "#f59e0b",
        danger: "#ef4444",
        success: "#10b981",
        muted: "#6b7280"
      },
      fontFamily: {
        heading: ["'JetBrains Mono'", "monospace"],
        body: ["system-ui", "sans-serif"]
      }
    },
  },
  plugins: [],
}
