import { useEffect, useId, useState, type ReactNode } from "react";
import { cn } from "../utils/cn";

/**
 * How long "Yes" stays disabled after the prompt appears. Stops a double-click
 * on the button that opened the prompt from also answering it.
 */
const YES_DELAY_MS = 300;

type ConfirmProps = {
  /** The question. Optional, for when the context already makes it clear. */
  message?: ReactNode;
  onYes: () => void;
  /** Also called when the user presses Escape. */
  onNo: () => void;
  /** Shows "Yes" in red, for actions like deleting. */
  danger?: boolean;
  className?: string;
};

/**
 * A small yes-or-no prompt shown in place, instead of a pop-up dialog. To make
 * accidental answers unlikely, "No" gets focus first, "Yes" and "No" sit at
 * opposite edges, and "Yes" is disabled for a moment after it appears.
 */
export function Confirm({
  message,
  onYes,
  onNo,
  danger = false,
  className,
}: ConfirmProps) {
  const messageId = useId();
  const [isYesReady, setIsYesReady] = useState(false);

  // A timer lives outside React, so it's started in an effect. The returned
  // function stops it if the prompt closes before the time is up.
  useEffect(() => {
    const timer = setTimeout(() => setIsYesReady(true), YES_DELAY_MS);
    return () => clearTimeout(timer);
  }, []);

  return (
    <div
      role="group"
      aria-labelledby={message ? messageId : undefined}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          onNo();
        }
      }}
      className={cn("flex flex-col justify-between gap-4", className)}
    >
      {message && (
        <p id={messageId} className="line-clamp-2 text-center break-words">
          {message}
        </p>
      )}
      <div className="flex justify-between">
        <button
          type="button"
          onClick={onYes}
          // A disabled button ignores clicks. It also looks faded until it's
          // ready, which hints that it just appeared.
          disabled={!isYesReady}
          className={cn(
            "rounded-md px-2 py-1 text-sm transition hover:bg-hover",
            "disabled:opacity-50",
            danger ? "text-danger" : "text-fg",
          )}
        >
          Yes
        </button>
        <button
          type="button"
          onClick={onNo}
          autoFocus
          className={cn(
            "rounded-md px-2 py-1 text-sm text-muted",
            "transition-colors hover:bg-hover hover:text-fg",
          )}
        >
          No
        </button>
      </div>
    </div>
  );
}
