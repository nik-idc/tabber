import defaultPictureUrl from "../assets/default-pfp.svg";
import homeIconUrl from "../assets/home.svg";
import { cn } from "../utils/cn";
import { Icon } from "./Icon";

/**
 * A profile picture. Without `src`, shows an icon that follows the theme's
 * colors: the default picture for a user, or a house for the local user
 * (tabs stored in this browser).
 *
 * - `square` (the default): rounded corners, for the big pictures. The icon
 *   takes half the width.
 * - `round`: a circle, for the small pictures, like the header's. The icon
 *   fills it, since it would be too small to read otherwise.
 */
export function Avatar({
  src,
  placeholder = "user",
  shape = "square",
  className,
}: {
  src?: string | null;
  placeholder?: "user" | "local";
  shape?: "square" | "round";
  className?: string;
}) {
  return (
    // A span, not a div, so it can go inside a button (the header's).
    <span
      className={cn(
        "flex aspect-square shrink-0 items-center justify-center",
        "overflow-hidden bg-surface-alt",
        shape === "round" ? "rounded-full" : "rounded-md",
        className,
      )}
    >
      {src ? (
        // Empty alt: the user's name is always shown next to the picture, so
        // screen readers don't need it described.
        <img src={src} alt="" className="size-full object-cover" />
      ) : (
        <Icon
          src={placeholder === "user" ? defaultPictureUrl : homeIconUrl}
          className={cn(
            "text-muted",
            shape === "round" ? "size-full" : "size-1/2",
          )}
        />
      )}
    </span>
  );
}
