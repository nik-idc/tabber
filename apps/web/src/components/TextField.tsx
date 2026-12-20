import { useEffect, useId, useRef, useState, type ComponentProps } from "react";
import secretHiddenIconUrl from "../assets/secret-hidden.svg";
import secretRevealedIconUrl from "../assets/secret-revealed.svg";
import type { ZodType } from "zod";
import { cn } from "../utils/cn";
import { Icon } from "./Icon";

/**
 * A labeled text input with an optional hint and error. Other props go to the
 * `<input>`. Password inputs get a button that shows and hides the password.
 * An error takes the hint's place while it shows, like Angular Material's
 * `<mat-error>` does.
 *
 * Errors come from two places:
 * - `schema`, checked in the browser (usually a field of a schema from
 *   `@tabber/shared`, which the API checks with too). Its message shows once the user leaves
 *   the field or tries to send the form, then updates as they type, so it
 *   goes away as soon as the value is fixed.
 * - `error`, from the API after sending. It shows until the value changes.
 * - `liveError`, from a check that runs while the user types, like whether a
 *   username is taken. It shows right away, and keeps the form from sending.
 *
 * `success` replaces the hint when there's no error, like "Available.".
 * `live` makes screen readers read the line under the field whenever it
 * changes, for fields whose check runs while the user types.
 */
export function TextField({
  label,
  hint,
  error,
  liveError,
  success,
  live = false,
  schema,
  className,
  type,
  onChange,
  onBlur,
  ...inputProps
}: {
  label: string;
  hint?: string;
  /** The API's message for this field. */
  error?: string;
  liveError?: string;
  success?: string;
  live?: boolean;
  schema?: ZodType;
} & ComponentProps<"input">) {
  const isPassword = type === "password";
  const [revealed, setRevealed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  // True once the user has left the field or tried to send the form.
  const [touched, setTouched] = useState(false);
  // The value when the form was last sent: the one the API's error is about.
  const [sentValue, setSentValue] = useState<string | null>(null);

  // Only the first problem, like the API.
  const schemaError = schema?.safeParse(value).error?.issues[0]?.message;
  const shownError =
    (touched ? schemaError : undefined) ??
    liveError ??
    (value === sentValue ? error : undefined);

  // Tells the browser whether the field is valid, so the form can check all
  // its fields at once before sending (see AuthForm).
  useEffect(() => {
    inputRef.current?.setCustomValidity(schemaError ?? liveError ?? "");
  }, [schemaError, liveError]);

  useEffect(() => {
    const input = inputRef.current;
    const form = input?.form;
    if (!input || !form) return;
    const sent = () => {
      setSentValue(input.value);
      // Hides the password again, so it isn't left on screen if the page
      // shows an error.
      setRevealed(false);
    };
    form.addEventListener("submit", sent);
    // React runs this when the field goes away, so no listener is left over.
    return () => form.removeEventListener("submit", sent);
  }, []);

  // useId makes an id that's unique on the page, to link the parts together.
  const id = useId();
  const noteId = `${id}-note`;
  // The line under the field: the error if there is one, else the success
  // message or the hint.
  const note = shownError ?? success ?? hint;

  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div className="relative flex flex-col">
        <input
          ref={inputRef}
          id={id}
          type={isPassword && revealed ? "text" : type}
          onChange={(event) => {
            setValue(event.target.value);
            onChange?.(event);
          }}
          onBlur={(event) => {
            setTouched(true);
            onBlur?.(event);
          }}
          // Fired when the form checks its fields before sending.
          onInvalid={() => setTouched(true)}
          aria-invalid={shownError ? true : undefined}
          // Screen readers read the note after the label.
          aria-describedby={note ? noteId : undefined}
          className={cn(
            "rounded-md border bg-surface px-3 py-2 text-fg",
            "transition-colors hover:border-muted",
            shownError ? "border-danger" : "border-border",
            // Room for the button, so text doesn't run under it.
            isPassword && "pr-10",
          )}
          {...inputProps}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setRevealed(!revealed)}
            // The name stays the same; `aria-pressed` tells screen readers
            // whether it's on.
            aria-label="Show password"
            aria-pressed={revealed}
            className={cn(
              "group absolute inset-y-0 right-0 flex w-10 items-center justify-center",
              "cursor-pointer text-muted transition-colors hover:text-fg",
            )}
          >
            {/* The icon shows the current state: closed eye while hidden. */}
            <Icon
              src={revealed ? secretRevealedIconUrl : secretHiddenIconUrl}
              className="size-5"
            />
            {/*
              The tooltip says what clicking does, so state and action are
              both on screen. Hidden from screen readers, which already hear
              the name and whether it's pressed.
            */}
            <span
              aria-hidden="true"
              className={cn(
                "pointer-events-none absolute right-0 bottom-full mb-1 hidden",
                "rounded bg-fg px-2 py-1 text-xs whitespace-nowrap text-page",
                "group-hover:block group-focus-visible:block",
              )}
            >
              {revealed ? "Hide password" : "Show password"}
            </span>
          </button>
        )}
      </div>
      {/*
        Always takes at least one line, even when empty, so an error that
        appears doesn't push the rest of the form down. Otherwise leaving a
        field by clicking the submit button could move the button away from
        under the pointer, and the click would be lost.
      */}
      <p
        id={noteId}
        aria-live={live ? "polite" : undefined}
        className={cn(
          "min-h-4 text-xs",
          shownError ? "text-danger" : success ? "text-accent" : "text-muted",
        )}
      >
        {note}
      </p>
    </div>
  );
}
