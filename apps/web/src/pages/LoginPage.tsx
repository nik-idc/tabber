import {
  Link,
  redirect,
  useActionData,
  type ActionFunctionArgs,
} from "react-router";
import { AuthForm } from "../components/AuthForm";
import { TextField } from "../components/TextField";
import { getCurrentUser, logIn } from "../data/account";
import { ApiError } from "../data/api";
import { loginSchema } from "@tabber/shared/auth";

/** Already logged in: nothing to do here. */
export async function loginLoader() {
  return (await getCurrentUser()) ? redirect("/me") : null;
}

/** Runs when the form is sent. Returns the errors, or leaves the page. */
export async function loginAction({ request }: ActionFunctionArgs) {
  const form = await request.formData();
  try {
    await logIn({
      login: String(form.get("login") ?? ""),
      password: String(form.get("password") ?? ""),
    });
  } catch (error) {
    if (error instanceof ApiError) return { message: error.message };
    throw error;
  }
  // Every loader runs again after an action, so the header sees the user.
  return redirect("/me");
}

export function LoginPage() {
  // What the action returned, after a failed attempt.
  const result = useActionData<typeof loginAction>();

  return (
    <AuthForm
      title="Log in"
      submitLabel="Log in"
      error={result?.message}
      footer={
        <>
          No account?{" "}
          <Link to="/signup" className="text-accent hover:underline">
            Sign up
          </Link>
        </>
      }
    >
      <TextField
        label="Username or email"
        name="login"
        schema={loginSchema.shape.login}
        autoComplete="username"
        required
        maxLength={254}
      />
      <TextField
        label="Password"
        name="password"
        type="password"
        schema={loginSchema.shape.password}
        autoComplete="current-password"
        required
        maxLength={128}
      />
      <Link
        to="/forgot-password"
        className="-mt-2 self-end text-sm text-accent hover:underline"
      >
        Forgot password?
      </Link>
    </AuthForm>
  );
}
