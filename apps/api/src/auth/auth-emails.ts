// The texts of the emails the API sends about accounts.
import type { Mail } from "../mail/mail.js";

/** Where the web app runs. Links in emails point there. */
function appUrl(path: string): string {
  return `${process.env.APP_URL ?? "http://localhost:5173"}${path}`;
}

export function verifyEmailMail(to: string, token: string): Mail {
  return {
    to,
    subject: "Confirm your email for Tabber",
    text: [
      "Welcome to Tabber!",
      "",
      "Open this link to confirm your email address. It works for 24 hours:",
      appUrl(`/verify-email?token=${token}`),
      "",
      "If you didn't sign up, ignore this email.",
    ].join("\n"),
  };
}

/** Sent when someone signs up with an email that already has an account. */
export function signupAttemptMail(to: string): Mail {
  return {
    to,
    subject: "Sign-up attempt on Tabber",
    text: [
      "Someone tried to sign up for Tabber with this email address, but it",
      "already has an account.",
      "",
      "If it was you, log in instead:",
      appUrl("/login"),
      "",
      "Forgot your password? Reset it here:",
      appUrl("/forgot-password"),
      "",
      "If it wasn't you, ignore this email. Your account is safe.",
    ].join("\n"),
  };
}

export function resetPasswordMail(to: string, token: string): Mail {
  return {
    to,
    subject: "Reset your Tabber password",
    text: [
      "Open this link to choose a new password. It works for 1 hour:",
      appUrl(`/reset-password?token=${token}`),
      "",
      "If you didn't ask for this, ignore this email. Your password stays",
      "the same.",
    ].join("\n"),
  };
}
