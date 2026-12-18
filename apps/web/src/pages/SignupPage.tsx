import {
  Link,
  redirect,
  useActionData,
  type ActionFunctionArgs,
} from "react-router";
import { AuthForm } from "../components/AuthForm";
import { TextField } from "../components/TextField";
import { ApiError, getCurrentUser, signUp } from "../data/account";

/** Already logged in: nothing to do here. */
export async function signupLoader() {
  return (await getCurrentUser()) ? redirect("/me") : null;
}

/** Runs when the form is sent. Returns the errors, or leaves the page. */
export async function signupAction({ request }: ActionFunctionArgs) {
  const form = await request.formData();
  try {
    await signUp({
      username: String(form.get("username") ?? ""),
      email: String(form.get("email") ?? ""),
      password: String(form.get("password") ?? ""),
    });
  } catch (error) {
    if (error instanceof ApiError) {
      return { message: error.message, fieldErrors: error.fieldErrors };
    }
    throw error;
  }
  return redirect("/me");
}

export function SignupPage() {
  const result = useActionData<typeof signupAction>();
  const fieldErrors = result?.fieldErrors ?? {};
  // The message for the whole form, when no single field is to blame.
  const formError =
    result && Object.keys(fieldErrors).length === 0
      ? result.message
      : undefined;

  // The browser checks the same rules as the API before sending (`required`,
  // `minLength`, `pattern`), so most mistakes show up without a request.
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
        autoComplete="username"
        required
        minLength={3}
        maxLength={30}
        pattern="[A-Za-z0-9_\-]+"
      />
      <TextField
        label="Email"
        name="email"
        type="email"
        hint="Never shown to anyone."
        error={fieldErrors.email}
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
        autoComplete="new-password"
        required
        minLength={8}
        maxLength={128}
      />
    </AuthForm>
  );
}
