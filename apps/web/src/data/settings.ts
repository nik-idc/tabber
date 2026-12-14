// The user's settings, kept in the browser's `localStorage`. Unlike tabs
// (IndexedDB), these are read synchronously, because the colors must be
// known before the page first paints.
//
// Phase 1 may sync settings to the account. Reads stay synchronous then too:
// the server value is copied here, and the page reads the copy.

import {
  DARK_THEMES,
  LIGHT_THEMES,
  type DarkThemeId,
  type LightThemeId,
} from "../theme/themes";

export const COLOR_MODES = ["system", "light", "dark"] as const;

/** "system" follows the operating system's light or dark setting. */
export type ColorMode = (typeof COLOR_MODES)[number];

/** How the app looks: the mode, and the theme to use for each kind. */
export type Appearance = {
  mode: ColorMode;
  lightTheme: LightThemeId;
  darkTheme: DarkThemeId;
};

const DEFAULT_APPEARANCE: Appearance = {
  mode: "system",
  lightTheme: "light",
  darkTheme: "dark",
};

/**
 * Where the appearance is stored, as JSON. `index.html` reads the same key
 * before the app loads, so keep the two in sync.
 */
const APPEARANCE_KEY = "tabber-appearance";

/** The saved appearance. Missing or unknown values use the defaults. */
export function getAppearance(): Appearance {
  const saved = readLocalStorage(APPEARANCE_KEY);
  // Values from an older version, or edited by hand, may be anything.
  return {
    mode: pick(COLOR_MODES, saved?.["mode"]) ?? DEFAULT_APPEARANCE.mode,
    lightTheme:
      pick(
        LIGHT_THEMES.map((theme) => theme.id),
        saved?.["lightTheme"],
      ) ?? DEFAULT_APPEARANCE.lightTheme,
    darkTheme:
      pick(
        DARK_THEMES.map((theme) => theme.id),
        saved?.["darkTheme"],
      ) ?? DEFAULT_APPEARANCE.darkTheme,
  };
}

/** Saves the appearance. To change the page's colors, see `applyAppearance`. */
export function saveAppearance(appearance: Appearance) {
  try {
    localStorage.setItem(APPEARANCE_KEY, JSON.stringify(appearance));
  } catch {
    // `localStorage` throws when the browser blocks it, for example when
    // cookies are blocked. Settings then last until the page closes.
  }
}

/** The allowed value equal to `value`, if there is one. */
function pick<T>(allowed: readonly T[], value: unknown): T | undefined {
  return allowed.find((item) => item === value);
}

/** The stored object under `key`, or undefined if it's missing or broken. */
function readLocalStorage(key: string): Record<string, unknown> | undefined {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    return typeof value === "object" && value !== null
      ? (value as Record<string, unknown>)
      : undefined;
  } catch {
    // Blocked storage (see above), or text that isn't JSON.
    return undefined;
  }
}
