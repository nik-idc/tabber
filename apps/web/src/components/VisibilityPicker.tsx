import { useState } from "react";
import { setVisibility, type Visibility } from "../data/tabs";
import { cn } from "../utils/cn";

const LABELS: Record<Visibility, string> = {
  private: "Private",
  unlisted: "Unlisted",
  public: "Public",
};

/** Said by screen readers and shown on hover. */
const DESCRIPTIONS: Record<Visibility, string> = {
  private: "Only you can open this tab.",
  unlisted: "Anyone with the link can view this tab. It isn't on your profile.",
  public: "Anyone can view this tab. It's listed on your profile.",
};

/** How long "Copied" shows after copying the link. */
const COPIED_MS = 2000;

/**
 * Who can open an account tab, and a button that copies its link once others
 * can open it. A change is saved right away.
 */
export function VisibilityPicker({
  tabId,
  initial,
}: {
  tabId: string;
  initial: Visibility;
}) {
  const [visibility, setShown] = useState(initial);
  const [error, setError] = useState(false);
  const [copied, setCopied] = useState(false);

  async function change(next: Visibility) {
    const previous = visibility;
    // Shown right away; put back if the save fails.
    setShown(next);
    setError(false);
    try {
      await setVisibility(tabId, next);
    } catch (caught) {
      console.error("Couldn't change who can open the tab.", caught);
      setShown(previous);
      setError(true);
    }
  }

  async function copyLink() {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), COPIED_MS);
  }

  return (
    <div className="flex items-center gap-2">
      {error && (
        <span role="alert" className="text-danger">
          Couldn't change it.
        </span>
      )}
      <label className="flex items-center gap-2">
        <span className="sr-only">Who can open this tab</span>
        <select
          value={visibility}
          onChange={(event) => void change(event.target.value as Visibility)}
          title={DESCRIPTIONS[visibility]}
          aria-description={DESCRIPTIONS[visibility]}
          className={cn(
            "rounded-md border border-border bg-page px-2 py-1 text-fg",
            "cursor-pointer transition-colors hover:bg-surface",
          )}
        >
          {Object.entries(LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {visibility !== "private" && (
        <button
          type="button"
          onClick={() => void copyLink()}
          className={cn(
            "rounded-md border border-border px-2 py-1",
            "transition-colors hover:bg-surface",
          )}
        >
          {/* Announced, so screen reader users know it worked. */}
          <span aria-live="polite">{copied ? "Copied" : "Copy link"}</span>
        </button>
      )}
    </div>
  );
}
