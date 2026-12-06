/**
 * Joins class names into one `className` string, skipping falsy values. This
 * lets long class lists be split into readable groups, and classes be added
 * conditionally:
 *
 * ```tsx
 * className={cn(
 *   "rounded-md border border-border",
 *   "hover:bg-hover",
 *   isActive && "border-accent",
 * )}
 * ```
 */
export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}
