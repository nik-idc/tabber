// The themes on the Settings page. Their colors live in `themes.css`, under
// the same ids. Keep the two in sync.

export const LIGHT_THEMES = [
  { id: "light", name: "Light" },
  { id: "dawn", name: "Dawn" },
  { id: "paper", name: "Paper" },
] as const;

export const DARK_THEMES = [
  { id: "dark", name: "Dark" },
  { id: "midnight", name: "Midnight" },
  { id: "obsidian", name: "Obsidian" },
] as const;

export type LightThemeId = (typeof LIGHT_THEMES)[number]["id"];
export type DarkThemeId = (typeof DARK_THEMES)[number]["id"];
