import { cn } from "../utils/cn";

type ThemeCardProps = {
  /** "light" or "dark": which kind of theme this card shows. */
  kind: "light" | "dark";
  id: string;
  name: string;
  /** The radio group's name. Cards with the same name are one choice. */
  group: string;
  checked: boolean;
  onSelect: () => void;
};

/**
 * A theme to pick, drawn in its own colors: the page, a surface on it, and
 * the accent on that. It's a radio button underneath, so the keyboard and
 * screen readers treat a row of cards as one choice.
 */
export function ThemeCard({
  kind,
  id,
  name,
  group,
  checked,
  onSelect,
}: ThemeCardProps) {
  return (
    <label className="flex cursor-pointer flex-col gap-2">
      {/*
        Hidden but still focusable and announced. `peer` lets the card below
        style itself from the input's state, with `peer-checked:` and
        `peer-focus-visible:`.
      */}
      <input
        type="radio"
        name={group}
        value={id}
        checked={checked}
        onChange={onSelect}
        className="peer sr-only"
      />
      {/*
        The theme's attribute gives this element that theme's variables, which
        `.theme-preview` exposes as `--preview-*` (see `theme/themes.css`).
      */}
      <span
        aria-hidden="true"
        data-light-theme={kind === "light" ? id : undefined}
        data-dark-theme={kind === "dark" ? id : undefined}
        className={cn(
          "theme-preview block rounded-lg border-2 border-border p-4",
          "bg-(--preview-page) transition-colors peer-checked:border-accent",
          "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2",
          "peer-focus-visible:outline-accent",
        )}
      >
        <span className="flex flex-col gap-2 rounded-md border border-(--preview-border) bg-(--preview-surface) p-3">
          <span className="text-sm font-semibold text-(--preview-fg)">Aa</span>
          <span className="h-3 w-10 rounded-full bg-(--preview-accent)" />
        </span>
      </span>
      <span className="text-sm">{name}</span>
    </label>
  );
}
