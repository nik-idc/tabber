import {
  Link,
  redirect,
  useActionData,
  type ActionFunctionArgs,
} from "react-router";
import { AuthForm } from "../components/AuthForm";
import { AuthNotice } from "../components/AuthNotice";
import { TextField } from "../components/TextField";
import { getCurrentUser, signUp } from "../data/account";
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

export function SignupPage() {
  const result = useActionData<typeof signupAction>();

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
