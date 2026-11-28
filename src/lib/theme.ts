export type Theme = "light" | "dark";

export const THEME_STORAGE_KEY = "invariant-theme";

export const THEME_INIT_SCRIPT = `(() => {
  let theme = "dark";
  try {
    const stored = localStorage.getItem("${THEME_STORAGE_KEY}");
    theme = stored === "light" || stored === "dark"
      ? stored
      : window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  } catch {}
  const root = document.documentElement;
  root.classList.toggle("dark", theme === "dark");
  root.classList.toggle("light", theme === "light");
  root.style.colorScheme = theme;
})();`;
