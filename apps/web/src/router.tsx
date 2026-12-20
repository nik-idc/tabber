import { createBrowserRouter, redirect, type RouteObject } from "react-router";
import { RootLayout, logoutAction, rootLoader } from "./layouts/RootLayout";
import { CreditsPage } from "./pages/CreditsPage";
import { MyTabsPage, myTabsAction, myTabsLoader } from "./pages/MyTabsPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { SearchPage, searchLoader } from "./pages/SearchPage";
import { SettingsPage, settingsAction } from "./pages/SettingsPage";
import { TrashPage, trashAction, trashLoader } from "./pages/TrashPage";

/**
 * Only added when accounts are on (see config.ts). Each page's code (and zod,
 * which the forms check fields with) downloads the first time it opens, so
 * visitors who never log in don't download it.
 */
const accountRoutes: RouteObject[] = [
  {
    path: "login",
    lazy: async () => {
      const page = await import("./pages/LoginPage");
      return {
        Component: page.LoginPage,
        loader: page.loginLoader,
        action: page.loginAction,
      };
    },
  },
  {
    path: "signup",
    lazy: async () => {
      const page = await import("./pages/SignupPage");
      return {
        Component: page.SignupPage,
        loader: page.signupLoader,
        action: page.signupAction,
      };
    },
  },
  // The pages behind the links in emails, and the form that sends one.
  {
    path: "verify-email",
    lazy: async () => {
      const page = await import("./pages/VerifyEmailPage");
      return {
        Component: page.VerifyEmailPage,
        loader: page.verifyEmailLoader,
        shouldRevalidate: page.verifyEmailShouldRevalidate,
      };
    },
  },
  {
    path: "forgot-password",
    lazy: async () => {
      const page = await import("./pages/ForgotPasswordPage");
      return {
        Component: page.ForgotPasswordPage,
        action: page.forgotPasswordAction,
      };
    },
  },
  {
    path: "reset-password",
    lazy: async () => {
      const page = await import("./pages/ResetPasswordPage");
      return {
        Component: page.ResetPasswordPage,
        action: page.resetPasswordAction,
      };
    },
  },
  // Anyone's public profile.
  { path: "u/:username", lazy: () => import("./pages/ProfilePage") },
  // No page: the header's "Log out" button posts here.
  { path: "logout", action: logoutAction },
];

export const router = createBrowserRouter(
  [
    {
      path: "/",
      // The id lets other routes read this route's loader data.
      id: "root",
      Component: RootLayout,
      loader: rootLoader,
      children: [
        // No home page yet, so "/" sends you to your tabs.
        { index: true, loader: () => redirect("/me") },
        {
          path: "me",
          Component: MyTabsPage,
          loader: myTabsLoader,
          action: myTabsAction,
        },
        {
          path: "trash",
          Component: TrashPage,
          loader: trashLoader,
          action: trashAction,
        },
        {
          path: "tab/:tabId",
          // Downloads the page's code (and TabUI) the first time a tab opens.
          lazy: () => import("./pages/TabPage"),
        },
        { path: "search", Component: SearchPage, loader: searchLoader },
        { path: "settings", Component: SettingsPage, action: settingsAction },
        { path: "credits", Component: CreditsPage },
        // The same check as ACCOUNTS_ENABLED (config.ts), written out here on
        // purpose: Vite turns it into `"off" !== "off"` in this file, so the
        // bundler sees right away that the account pages are never used and
        // builds no files for them.
        ...(import.meta.env.VITE_ACCOUNTS !== "off" ? accountRoutes : []),
        { path: "*", Component: NotFoundPage },
      ],
    },
  ],
  {
    // The folder the app is served from: "/" locally, "/tabber/" on GitHub
    // Pages. Routes and links in the code leave it out; the router adds it.
    basename: import.meta.env.BASE_URL,
  },
);
