import { useId, useRef, type KeyboardEvent, type ReactNode } from "react";
import { cn } from "../utils/cn";

// "Tab" here is the interface control, like Angular Material's `mat-tab`,
// not a guitar tab.

type TabStripProps<K extends string> = {
  /** What the tabs choose between, for screen readers. */
  label: string;
  items: { key: K; label: string }[];
  selected: K;
  onSelect: (key: K) => void;
  /** The selected tab's content. */
  children: ReactNode;
};

/**
 * A row of tabs with one panel below it, which shows the selected tab's
 * content. A bar under the selected tab slides when the selection changes.
 *
 * Follows the WAI-ARIA tabs pattern, so screen readers announce it as tabs.
 * Only the selected tab is reached with the Tab key; the arrow keys, Home,
 * and End move between tabs and select them.
 * https://www.w3.org/WAI/ARIA/apg/patterns/tabs/
 */
export function TabStrip<K extends string>({
  label,
  items,
  selected,
  onSelect,
  children,
}: TabStripProps<K>) {
  const id = useId();
  const buttonsRef = useRef(new Map<K, HTMLButtonElement>());
  const selectedIndex = Math.max(
    items.findIndex((item) => item.key === selected),
    0,
  );

  function handleKeyDown(event: KeyboardEvent) {
    const last = items.length - 1;
    const next = {
      ArrowLeft: selectedIndex === 0 ? last : selectedIndex - 1,
      ArrowRight: selectedIndex === last ? 0 : selectedIndex + 1,
      Home: 0,
      End: last,
    }[event.key];
    if (next === undefined) return;
    // Stops Home and End from scrolling the page.
    event.preventDefault();
    const key = items[next].key;
    onSelect(key);
    buttonsRef.current.get(key)?.focus();
  }

  return (
    <div className="flex flex-col gap-3">
      <div
        role="tablist"
        aria-label={label}
        onKeyDown={handleKeyDown}
        className="relative flex border-b border-border"
      >
        {items.map((item) => {
          const isSelected = item.key === selected;
          return (
            <button
              key={item.key}
              ref={(button) => {
                if (button) buttonsRef.current.set(item.key, button);
                else buttonsRef.current.delete(item.key);
              }}
              type="button"
              role="tab"
              id={`${id}-${item.key}`}
              aria-selected={isSelected}
              aria-controls={`${id}-panel`}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => onSelect(item.key)}
              className={cn(
                // Every tab is equally wide, so the bar below can be placed
                // with percentages.
                "flex-1 cursor-pointer px-4 py-2.5 text-sm font-medium",
                "transition-colors hover:bg-surface",
                isSelected ? "text-fg" : "text-muted",
              )}
            >
              {item.label}
            </button>
          );
        })}
        {/* The bar under the selected tab. It slides to a newly picked tab. */}
        <span
          aria-hidden="true"
          className="absolute -bottom-px h-0.5 bg-accent transition-[left] duration-200 ease-out"
          style={{
            width: `${100 / items.length}%`,
            left: `${(100 / items.length) * selectedIndex}%`,
          }}
        />
      </div>
      <div
        role="tabpanel"
        id={`${id}-panel`}
        aria-labelledby={`${id}-${items[selectedIndex].key}`}
      >
        {children}
      </div>
    </div>
  );
}
