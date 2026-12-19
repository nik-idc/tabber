import type { ReactNode } from "react";
import { Form, useNavigation } from "react-router";
import { cn } from "../utils/cn";

/**
 * The frame shared by the login and sign-up pages: a title, a form that
 * posts to the page's action, an error, and a submit button.
 */
export function AuthForm({
  title,
  submitLabel,
  error,
  children,
  footer,
}: {
  title: string;
  submitLabel: string;
  /** A message for the whole form, such as a wrong password. */
  error?: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  // "submitting" while the action runs.
  const busy = useNavigation().state === "submitting";

  return (
    <div className="mx-auto flex max-w-sm flex-col gap-6 p-6">
      <h1 className="text-2xl font-bold">{title}</h1>
      <Form
        method="post"
        // Turns off the browser's own error popups; the fields show their
        // errors themselves (see TextField).
        noValidate
        onSubmit={(event) => {
          // Asks every field whether it's valid. Each invalid one gets an
          // "invalid" event and shows its error. Then the first one gets the
          // focus, and nothing is sent.
          const form = event.currentTarget;
          if (!form.checkValidity()) {
            event.preventDefault();
            form.querySelector<HTMLElement>(":invalid")?.focus();
          }
        }}
        className={cn(
          "flex flex-col gap-4 p-4",
          "rounded-md border border-border bg-surface",
        )}
      >
        {children}
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
          className={cn(
            "rounded-md bg-accent px-3 py-2 font-medium text-page",
            "cursor-pointer transition-opacity hover:opacity-90",
            "disabled:cursor-wait disabled:opacity-60",
          )}
        >
          {submitLabel}
        </button>
      </Form>
      <p className="text-sm text-muted">{footer}</p>
    </div>
  );
}
