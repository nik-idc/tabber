import { useState } from "react";
import { useRouteLoaderData, type ActionFunctionArgs } from "react-router";
import { ProfileSettings } from "../components/ProfileSettings";
import { ThemeCard } from "../components/ThemeCard";
import { removeAvatar, updateDisplayName, uploadAvatar } from "../data/account";
import { ApiError } from "../data/api";
import {
  COLOR_MODES,
  getAppearance,
  saveAppearance,
  type Appearance,
  type ColorMode,
} from "../data/settings";
import type { rootLoader } from "../layouts/RootLayout";
import { applyAppearance } from "../theme/appearance";
import { DARK_THEMES, LIGHT_THEMES } from "../theme/themes";

const MODE_LABELS: Record<ColorMode, string> = {
  system: "System",
  light: "Light",
  dark: "Dark",
};

const LEGEND_CLASS = "mb-3 font-semibold";
const CARD_GRID_CLASS = "grid grid-cols-2 gap-4 sm:grid-cols-3";

/**
 * The profile forms. Each returns `error`: null when it worked, so the form
 * can say so. The header's loader runs again afterwards, so the new picture
 * and name show everywhere.
 */
export async function settingsAction({ request }: ActionFunctionArgs) {
  const form = await request.formData();
  const intent = form.get("intent");
  try {
    switch (intent) {
      case "display-name":
        await updateDisplayName(String(form.get("displayName") ?? ""));
        break;
      case "avatar": {
        const image = form.get("avatar");
        if (!(image instanceof Blob)) throw new Error("No picture was sent.");
        await uploadAvatar(image);
        break;
      }
      case "remove-avatar":
        await removeAvatar();
        break;
      default:
        throw new Error(`Unknown intent: ${String(intent)}`);
    }
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    return { error: error.message };
  }
  return { error: null };
}

export function SettingsPage() {
  // The layout's loader data: who's logged in. "root" is its route id.
  const user = useRouteLoaderData<typeof rootLoader>("root")?.user;
  // Settings are read synchronously, so no loader is needed. The function
  // form runs `getAppearance` once, on the first render only.
  const [appearance, setAppearance] = useState(getAppearance);

  /** Changes part of the appearance, then saves and shows the result. */
  function change(changes: Partial<Appearance>) {
    const next = { ...appearance, ...changes };
    setAppearance(next);
    saveAppearance(next);
    applyAppearance(next);
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8 p-6">
      <h1 className="text-2xl font-bold">Settings</h1>

      {user && <ProfileSettings user={user} />}

      <section className="flex flex-col gap-6">
        <h2 className="text-lg font-semibold">Theme</h2>

        {/* A fieldset groups radio buttons, and its legend names them. */}
        <fieldset>
          <legend className={LEGEND_CLASS}>Mode</legend>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            {COLOR_MODES.map((mode) => (
              <label key={mode} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="mode"
                  value={mode}
                  checked={appearance.mode === mode}
                  onChange={() => change({ mode })}
                  className="accent-accent"
                />
                {MODE_LABELS[mode]}
              </label>
            ))}
          </div>
          <p className="mt-2 text-sm text-muted">
            System uses your light or dark theme, following your device.
          </p>
        </fieldset>

        <fieldset>
          <legend className={LEGEND_CLASS}>Light theme</legend>
          <div className={CARD_GRID_CLASS}>
            {LIGHT_THEMES.map((theme) => (
              <ThemeCard
                key={theme.id}
                kind="light"
                id={theme.id}
                name={theme.name}
                group="light-theme"
                checked={appearance.lightTheme === theme.id}
                onSelect={() => change({ lightTheme: theme.id })}
              />
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className={LEGEND_CLASS}>Dark theme</legend>
          <div className={CARD_GRID_CLASS}>
            {DARK_THEMES.map((theme) => (
              <ThemeCard
                key={theme.id}
                kind="dark"
                id={theme.id}
                name={theme.name}
                group="dark-theme"
                checked={appearance.darkTheme === theme.id}
                onSelect={() => change({ darkTheme: theme.id })}
              />
            ))}
          </div>
        </fieldset>
      </section>
    </div>
  );
}
