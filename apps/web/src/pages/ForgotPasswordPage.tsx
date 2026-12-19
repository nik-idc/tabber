import { Link, useActionData, type ActionFunctionArgs } from "react-router";
import { AuthForm } from "../components/AuthForm";
import { AuthNotice } from "../components/AuthNotice";
import { TextField } from "../components/TextField";
import { requestPasswordReset } from "../data/account";
import { ApiError } from "../data/api";
import { forgotPasswordSchema } from "@tabber/shared/auth";

export async function forgotPasswordAction({ request }: ActionFunctionArgs) {
  const email = String((await request.formData()).get("email") ?? "");
  try {
    await requestPasswordReset(email);
  } catch (error) {
    if (error instanceof ApiError) {
      return { sent: false as const, message: error.message };
    }
    throw error;
  }
  return { sent: true as const, email };
}

export function ForgotPasswordPage() {
  const result = useActionData<typeof forgotPasswordAction>();

  if (result?.sent) {
    // "If": the API doesn't say whether the email has an account.
    return (
      <AuthNotice title="Check your email">
        <p>
          If <strong className="break-all">{result.email}</strong> has an
          account, we sent it a link to choose a new password. It works for 1
          hour.
        </p>
        <p className="text-sm text-muted">
          No email? Check your spam folder, or make sure it's the email you
          signed up with.
        </p>
      </AuthNotice>
    );
  }

  return (
    <AuthForm
      title="Forgot password"
      submitLabel="Send link"
      error={result?.message}
      footer={
        <>
          Remembered it?{" "}
          <Link to="/login" className="text-accent hover:underline">
            Log in
          </Link>
        </>
      }
    >
      <p className="text-sm text-muted">
        Enter the email you signed up with. We'll send you a link to choose a
        new password.
      </p>
      <TextField
        label="Email"
        name="email"
        type="email"
        schema={forgotPasswordSchema.shape.email}
        autoComplete="email"
        required
        maxLength={254}
      />
    </AuthForm>
  );
}
