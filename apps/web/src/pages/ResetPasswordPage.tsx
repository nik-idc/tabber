import {
  Link,
  redirect,
  useActionData,
  useSearchParams,
  type ActionFunctionArgs,
} from "react-router";
import { AuthForm } from "../components/AuthForm";
import { TextField } from "../components/TextField";
import { resetPassword } from "../data/account";
import { ApiError } from "../data/api";
import { resetPasswordSchema } from "@tabber/shared/auth";

export async function resetPasswordAction({ request }: ActionFunctionArgs) {
  const form = await request.formData();
  try {
    await resetPassword({
      token: String(form.get("token") ?? ""),
      password: String(form.get("password") ?? ""),
    });
  } catch (error) {
    if (error instanceof ApiError) {
      return { message: error.message, fieldErrors: error.fieldErrors };
    }
    throw error;
  }
  // The API logged us in.
  return redirect("/me");
}

/** Opened from the link in the reset email. */
export function ResetPasswordPage() {
  const result = useActionData<typeof resetPasswordAction>();
  const [searchParams] = useSearchParams();
  const fieldErrors = result?.fieldErrors ?? {};
  // A problem with the link, or anything else that isn't the password.
  const formError = fieldErrors.password
    ? undefined
    : (fieldErrors.token ?? result?.message);

  return (
    <AuthForm
      title="Choose a new password"
      submitLabel="Save password"
      error={formError}
      footer={
        <>
          Link not working?{" "}
          <Link to="/forgot-password" className="text-accent hover:underline">
            Get a new one
          </Link>
        </>
      }
    >
      {/* The token from the link goes along with the form. */}
      <input
        type="hidden"
        name="token"
        value={searchParams.get("token") ?? ""}
      />
      <TextField
        label="New password"
        name="password"
        type="password"
        hint="At least 8 characters. You'll be logged out everywhere else."
        error={fieldErrors.password}
        schema={resetPasswordSchema.shape.password}
        autoComplete="new-password"
        required
        maxLength={128}
      />
    </AuthForm>
  );
}
