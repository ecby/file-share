export type ThemeMode = "system" | "light" | "dark";

const themeStorageKey = "file-share-theme";

export function readThemeMode(): ThemeMode {
  const storedMode = localStorage.getItem(themeStorageKey);
  if (storedMode === "light" || storedMode === "dark" || storedMode === "system") {
    return storedMode;
  }
  return "system";
}

export function saveThemeMode(mode: ThemeMode) {
  localStorage.setItem(themeStorageKey, mode);
}

export function applyThemeMode(mode: ThemeMode) {
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const dark = mode === "dark" || (mode === "system" && prefersDark);
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
}

