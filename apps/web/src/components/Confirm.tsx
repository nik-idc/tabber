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
  /** More about what "Yes" does, in smaller text below the question. */
  detail?: ReactNode;
  onYes: () => void;
  /** Also called when the user presses Escape. */
  onNo: () => void;
  /** Shows "Yes" in red, for actions like deleting. */
  danger?: boolean;
  /**
   * "card" (the default) fills a card: the question on top, "Yes" and "No"
   * at the bottom corners. "row" fits in a row of buttons: everything on one
   * line, with buttons as tall as the ones it replaces.
   */
  layout?: "card" | "row";
  /**
   * Replaces the look of "Yes" and "No" in a row, to match the buttons
   * around it. By default they look like the page's bordered buttons.
   */
  rowButtonClassName?: string;
  className?: string;
};

/**
 * A small yes-or-no prompt shown in place, instead of a pop-up dialog. To make
 * accidental answers unlikely, "No" gets focus first, "Yes" and "No" sit at
 * opposite edges, and "Yes" is disabled for a moment after it appears.
 */
export function Confirm({
  message,
  detail,
  onYes,
  onNo,
  danger = false,
  layout = "card",
  rowButtonClassName = "rounded-md border border-border px-3 py-1.5 font-medium",
  className,
}: ConfirmProps) {
  const isRow = layout === "row";
  // In a row, like the buttons around it, so the row keeps its height.
  const buttonClass = isRow
    ? rowButtonClassName
    : "rounded-md px-2 py-1 text-sm";
  const messageId = useId();
  const detailId = useId();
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
      aria-describedby={detail ? detailId : undefined}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          onNo();
        }
      }}
      className={cn(
        isRow
          ? "flex items-center gap-4"
          : "flex flex-col justify-between gap-4",
        className,
      )}
    >
      {(message || detail) && (
        // In a row, the detail goes next to the question when there's room,
        // so the row doesn't get taller.
        <div
          className={
            isRow
              ? "flex flex-wrap items-baseline gap-x-2"
              : "flex flex-col gap-1"
          }
        >
          {message && (
            <p
              id={messageId}
              className={
                isRow ? "font-medium" : "line-clamp-2 text-center break-words"
              }
            >
              {message}
            </p>
          )}
          {detail && (
            <p
              id={detailId}
              className={cn("text-sm text-muted", !isRow && "text-center")}
            >
              {detail}
            </p>
          )}
        </div>
      )}
      <div className={isRow ? "flex gap-2" : "flex justify-between"}>
        <button
          type="button"
          onClick={onYes}
          // A disabled button ignores clicks. It also looks faded until it's
          // ready, which hints that it just appeared.
          disabled={!isYesReady}
          className={cn(
            buttonClass,
            "transition hover:bg-hover disabled:opacity-50",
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
            buttonClass,
            "text-muted transition-colors hover:bg-hover hover:text-fg",
          )}
        >
          No
        </button>
      </div>
    </div>
  );
}
