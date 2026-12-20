import { useEffect, useId, useRef, useState } from "react";
import { Form, Link } from "react-router";
import type { User } from "../data/account";
import { cn } from "../utils/cn";
import { Avatar } from "./Avatar";

const MENU_ITEM_CLASS = cn(
  "block w-full rounded px-2 py-1.5 text-left text-sm",
  "cursor-pointer transition-colors hover:bg-hover",
);

/**
 * A round button with the profile picture, or the default one. It opens a small menu with the names, a link to the
 * profile, and "Log out". Clicking outside or pressing Escape closes it.
 */
export function AccountMenu({ user }: { user: User }) {
  const { username, displayName, avatarUrl } = user;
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
          "block rounded-full",
          "cursor-pointer transition-opacity hover:opacity-90",
        )}
      >
        <Avatar src={avatarUrl} shape="round" className="size-8" />
      </button>
      {open && (
        <div
          id={menuId}
          className={cn(
            "absolute top-full right-0 mt-2 flex w-48 flex-col p-1",
            "rounded-md border border-border bg-surface shadow-md",
          )}
        >
          <div className="px-2 py-1.5">
            <p className="truncate text-sm font-medium">
              {displayName ?? username}
            </p>
            {displayName && (
              <p className="truncate text-xs text-muted">@{username}</p>
            )}
          </div>
          <Link
            to={`/u/${username}`}
            onClick={() => setOpen(false)}
            className={MENU_ITEM_CLASS}
          >
            Your profile
          </Link>
          <Form method="post" action="/logout">
            <button type="submit" className={MENU_ITEM_CLASS}>
              Log out
            </button>
          </Form>
        </div>
      )}
    </div>
  );
}
