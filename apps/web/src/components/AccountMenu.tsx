import { useEffect, useId, useRef, useState } from "react";
import { Form } from "react-router";
import { cn } from "../utils/cn";

/**
 * A round button with the first letter of the username. It opens a small
 * menu with the username and "Log out". Clicking outside or pressing Escape
 * closes it.
 */
export function AccountMenu({ username }: { username: string }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuId = useId();

  // Listens on the whole page, but only while the menu is open.
  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    // Cleanup: runs when the menu closes or the component goes away.
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        // Tells screen readers that the button shows and hides the menu.
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`Account: ${username}`}
        onClick={() => setOpen((wasOpen) => !wasOpen)}
        className={cn(
          "flex size-8 items-center justify-center rounded-full",
          "bg-accent font-semibold text-page uppercase",
          "cursor-pointer transition-opacity hover:opacity-90",
        )}
      >
        {username[0]}
      </button>
      {open && (
        <div
          id={menuId}
          className={cn(
            "absolute top-full right-0 mt-2 flex w-48 flex-col p-1",
            "rounded-md border border-border bg-surface shadow-md",
          )}
        >
          <p className="truncate px-2 py-1.5 text-sm font-medium">{username}</p>
          <Form method="post" action="/logout">
            <button
              type="submit"
              className={cn(
                "w-full rounded px-2 py-1.5 text-left text-sm",
                "cursor-pointer transition-colors hover:bg-hover",
              )}
            >
              Log out
            </button>
          </Form>
        </div>
      )}
    </div>
  );
}
