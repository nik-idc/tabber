import type { Appearance } from "../data/settings";

/**
 * Changes the page's colors at once, by setting attributes on `<html>` that
 * the CSS reads:
 * - `data-mode`: "light" or "dark". Without it, the page follows the
 *   operating system (see `index.css`).
 * - `data-light-theme` and `data-dark-theme`: the picked themes (see
 *   `theme/themes.css`).
 *
 * `index.html` sets the same attributes before the page first paints.
 */
export function applyAppearance({ mode, lightTheme, darkTheme }: Appearance) {
  const root = document.documentElement;
  if (mode === "system") {
    delete root.dataset["mode"];
  } else {
    root.dataset["mode"] = mode;
  }
  root.dataset["lightTheme"] = lightTheme;
  root.dataset["darkTheme"] = darkTheme;
}
