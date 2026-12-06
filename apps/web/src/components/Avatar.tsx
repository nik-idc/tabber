import homeIconUrl from "../assets/home.svg";
import { Icon } from "./Icon";
import { cn } from "../utils/cn";

/**
 * A square profile picture. Without `src`, shows a default house icon that
 * follows the theme's colors.
 */
export function Avatar({
  src,
  className,
}: {
  src?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex aspect-square items-center justify-center",
        "overflow-hidden rounded-md bg-surface-alt",
        className,
      )}
    >
      {src ? (
        // Empty alt: the user's name is always shown next to the picture, so
        // screen readers don't need it described.
        <img src={src} alt="" className="size-full object-cover" />
      ) : (
        <Icon src={homeIconUrl} className="size-1/2 text-muted" />
      )}
    </div>
  );
}
