/** @type {import('tailwindcss').Config} */
export default {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    darkMode: 'class',
    theme: {
        extend: {
            colors: {
                primary: "var(--color-primary)",
                secondary: "var(--color-secondary)",
                cta: "var(--color-cta)",
                background: "var(--color-bg)",
                surface: "var(--color-surface)",
                panel: "var(--color-panel)",
                text: "var(--color-text)",
                muted: "var(--color-muted)",
                border: "var(--color-border)",
                hover: "var(--color-hover)",
            },
            fontFamily: {
                sans: ['"Fira Sans"', 'ui-sans-serif', 'system-ui'],
                mono: ['"Fira Code"', 'ui-monospace', 'SFMono-Regular'],
            }
        },
    },
    plugins: [],
}
