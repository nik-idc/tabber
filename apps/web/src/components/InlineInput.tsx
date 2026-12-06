import { cn } from "../utils/cn";

type InlineInputProps = {
  /** The saved value. */
  value: string;
  /** Called with the new value when the user finishes editing a change. */
  onCommit: (value: string) => void;
  /** Read by screen readers, since there's no visible label. */
  label: string;
  placeholder?: string;
  /** Used when the user clears the input. */
  fallback?: string;
  className?: string;
};

/**
 * An input that looks like plain text until you hover or focus it, like titles
 * in Google Docs. Enter or clicking away saves; Escape undoes the edit.
 */
export function InlineInput({
  value,
  onCommit,
  label,
  placeholder,
  fallback = "",
  className,
}: InlineInputProps) {
  return (
    <input
      // "Uncontrolled" input: the browser keeps track of what's typed, and we
      // only read it when editing ends. `defaultValue` sets the starting text.
      defaultValue={value}
      aria-label={label}
      placeholder={placeholder}
      autoComplete="off"
      onBlur={(event) => {
        const input = event.currentTarget;
        const newValue = input.value.trim() || fallback;
        input.value = newValue;
        if (newValue !== value) {
          onCommit(newValue);
        }
      }}
      onKeyDown={(event) => {
        const input = event.currentTarget;
        if (event.key === "Enter") {
          input.blur();
        } else if (event.key === "Escape") {
          input.value = value;
          input.blur();
        }
      }}
      className={cn(
        // Negative margin plus padding: the text lines up with the text around
        // it, but the hover and focus background gets some room.
        "-mx-1 min-w-0 truncate rounded-sm bg-transparent px-1",
        "transition-colors placeholder:text-muted",
        "hover:bg-page/50 focus:bg-page focus-visible:outline-offset-0",
        className,
      )}
    />
  );
}
