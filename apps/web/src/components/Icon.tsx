import { cn } from "../utils/cn";

/**
 * Shows an SVG file in the current text color, so it works in any theme: set
 * the color with a `text-*` class and the size with `size-*`.
 *
 * It uses the SVG as a CSS mask: the SVG's shape works like a stencil, and the
 * element's background (`bg-current`, the text color) shows through it.
 * A plain `<img>` can't do this, because an image can't see the page's colors.
 */
export function Icon({ src, className }: { src: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      // The URL is only known at build time, so it goes in `style`. Tailwind
      // can't use class names built from variables.
      style={{ maskImage: `url("${src}")` }}
      className={cn(
        "inline-block bg-current mask-contain mask-center mask-no-repeat",
        className,
      )}
    />
  );
}
