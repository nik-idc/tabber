import type { ReactNode } from "react";

/**
 * A message in place of a form, such as "Check your email". Laid out like
 * AuthForm, so the page doesn't jump when one replaces the other.
 */
export function AuthNotice({
  title,
  children,
  footer,
}: {
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="mx-auto flex max-w-sm flex-col gap-6 p-6">
      <h1 className="text-2xl font-bold">{title}</h1>
      <div className="flex flex-col gap-3 rounded-md border border-border bg-surface p-4">
        {children}
      </div>
      {footer && <p className="text-sm text-muted">{footer}</p>}
    </div>
  );
}
