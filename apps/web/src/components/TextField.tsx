import { useId, type ComponentProps } from "react";
import { cn } from "../utils/cn";

/**
 * A labeled text input with an optional hint and error. Other props go to the
 * `<input>`.
 */
export function TextField({
  label,
  hint,
  error,
  className,
  ...inputProps
}: {
  label: string;
  hint?: string;
  error?: string;
} & ComponentProps<"input">) {
  // useId makes an id that's unique on the page, to link the parts together.
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  // Screen readers read these after the label.
  const describedBy = [hint && hintId, error && errorId].filter(Boolean);

  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy.join(" ") || undefined}
        className={cn(
          "rounded-md border bg-surface px-3 py-2 text-fg",
          "transition-colors hover:border-muted",
          error ? "border-danger" : "border-border",
        )}
        {...inputProps}
      />
      {hint && (
        <p id={hintId} className="text-xs text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}
