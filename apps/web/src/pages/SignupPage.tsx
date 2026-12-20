import { useEffect, useState } from "react";
import {
  Link,
  redirect,
  useActionData,
  type ActionFunctionArgs,
} from "react-router";
import { AuthForm } from "../components/AuthForm";
import { AuthNotice } from "../components/AuthNotice";
import { TextField } from "../components/TextField";
import { getCurrentUser, isUsernameAvailable, signUp } from "../data/account";
import { ApiError } from "../data/api";
import { signupSchema } from "@tabber/shared/auth";

/** Already logged in: nothing to do here. */
export async function signupLoader() {
  return (await getCurrentUser()) ? redirect("/me") : null;
}

/** Runs when the form is sent. Returns the errors, or that it worked. */
export async function signupAction({ request }: ActionFunctionArgs) {
  const form = await request.formData();
  const email = String(form.get("email") ?? "");
  try {
    await signUp({
      username: String(form.get("username") ?? ""),
      email,
      password: String(form.get("password") ?? ""),
    });
  } catch (error) {
    if (error instanceof ApiError) {
      return {
        sent: false as const,
        message: error.message,
        fieldErrors: error.fieldErrors,
      };
    }
    throw error;
  }
  return { sent: true as const, email };
}

/** How long typing must pause before the username is checked. */
const CHECK_DELAY_MS = 300;

/**
 * Asks the API whether a username is free, once typing pauses. Only names
 * that pass the rules are checked; the field shows the rules' own errors.
 * Undefined while there's no answer for the current name.
 */
function useUsernameAvailability(input: string): boolean | undefined {
  const parsed = signupSchema.shape.username.safeParse(input);
  // The name as the API stores it: trimmed and lowercase.
  const name = parsed.success ? parsed.data : null;
  const [answer, setAnswer] = useState<{ name: string; available: boolean }>();

  useEffect(() => {
    if (!name) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      isUsernameAvailable(name, controller.signal)
        .then((available) => {
          if (available !== null) setAnswer({ name, available });
        })
        // Cancelled because the name changed: nothing to do.
        .catch(() => {});
    }, CHECK_DELAY_MS);
    // Runs when the name changes again: a newer check replaces this one.
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [name]);

  return answer && answer.name === name ? answer.available : undefined;
}

export function SignupPage() {
  const result = useActionData<typeof signupAction>();
  const [username, setUsername] = useState("");
  const isAvailable = useUsernameAvailability(username);

  // `sent` tells TypeScript which of the two results this is.
  if (result?.sent) {
    return (
      <AuthNotice title="Check your email">
        <p>
          We sent a link to{" "}
          <strong className="break-all">{result.email}</strong>. Open it to
          finish signing up. It works for 24 hours.
        </p>
        <p className="text-sm text-muted">
          No email? Check your spam folder, or{" "}
          <Link to="/login" className="text-accent hover:underline">
            log in
          </Link>{" "}
          to get a new link.
        </p>
      </AuthNotice>
    );
  }

  const fieldErrors = result?.fieldErrors ?? {};
  // The message for the whole form, when no single field is to blame.
  const formError =
    result && Object.keys(fieldErrors).length === 0
      ? result.message
      : undefined;

  // Each field checks the same rules as the API while the user types
  // (`schema`), so most mistakes show up without a request.
  return (
    <AuthForm
      title="Sign up"
      submitLabel="Sign up"
      error={formError}
      footer={
        <>
          Have an account?{" "}
          <Link to="/login" className="text-accent hover:underline">
            Log in
          </Link>
        </>
      }
    >
      <TextField
        label="Username"
        name="username"
        hint="3 to 30 letters, digits, - and _. Shown on your profile."
        error={fieldErrors.username}
        liveError={
          isAvailable === false ? "This username is taken." : undefined
        }
        success={isAvailable ? "Available." : undefined}
        live
        onChange={(event) => setUsername(event.target.value)}
        schema={signupSchema.shape.username}
        autoComplete="username"
        required
        maxLength={30}
      />
      <TextField
        label="Email"
        name="email"
        type="email"
        hint="Never shown to anyone."
        error={fieldErrors.email}
        schema={signupSchema.shape.email}
        autoComplete="email"
        required
        maxLength={254}
      />
      <TextField
        label="Password"
        name="password"
        type="password"
        hint="At least 8 characters."
        error={fieldErrors.password}
        schema={signupSchema.shape.password}
        autoComplete="new-password"
        required
        maxLength={128}
      />
    </AuthForm>
  );
}
