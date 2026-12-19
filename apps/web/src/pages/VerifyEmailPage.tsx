import { Link, useLoaderData, type LoaderFunctionArgs } from "react-router";
import { AuthNotice } from "../components/AuthNotice";
import { verifyEmail } from "../data/account";
import { ApiError } from "../data/api";

/**
 * Opened from the link in the confirmation email. Confirms the email as soon
 * as the page loads. It doesn't log in, because some email scanners open
 * every link in an email; they would get the session.
 */
export async function verifyEmailLoader({ request }: LoaderFunctionArgs) {
  const token = new URL(request.url).searchParams.get("token") ?? "";
  try {
    await verifyEmail(token);
    return { error: null };
  } catch (error) {
    if (error instanceof ApiError) return { error: error.message };
    throw error;
  }
}

/**
 * Loaders run again after any form on the page is sent, such as "Log out" in
 * the header. A second try would fail, since a link works once.
 */
export function verifyEmailShouldRevalidate() {
  return false;
}

export function VerifyEmailPage() {
  const { error } = useLoaderData<typeof verifyEmailLoader>();
  const logInLink = (
    <Link to="/login" className="text-accent hover:underline">
      Log in
    </Link>
  );

  if (error) {
    return (
      <AuthNotice title="This link doesn't work">
        <p role="alert">{error}</p>
        <p className="text-sm text-muted">
          {logInLink} to get a new one. If your email is already confirmed, you
          just log in as usual.
        </p>
      </AuthNotice>
    );
  }
  return (
    <AuthNotice title="Email confirmed">
      <p>Thanks! Your account is ready.</p>
      <p>{logInLink} to start.</p>
    </AuthNotice>
  );
}
