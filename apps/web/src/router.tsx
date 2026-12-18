import { createBrowserRouter, redirect, type RouteObject } from "react-router";
import { ACCOUNTS_ENABLED } from "./config";
import { RootLayout, logoutAction, rootLoader } from "./layouts/RootLayout";
import { CreditsPage } from "./pages/CreditsPage";
import { LoginPage, loginAction, loginLoader } from "./pages/LoginPage";
import { MyTabsPage, myTabsAction, myTabsLoader } from "./pages/MyTabsPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { SearchPage, searchLoader } from "./pages/SearchPage";
import { SettingsPage } from "./pages/SettingsPage";
import { SignupPage, signupAction, signupLoader } from "./pages/SignupPage";

/** Only added when accounts are on (see config.ts). */
const accountRoutes: RouteObject[] = [
  {
    path: "login",
    Component: LoginPage,
    loader: loginLoader,
    action: loginAction,
  },
  {
    path: "signup",
    Component: SignupPage,
    loader: signupLoader,
    action: signupAction,
  },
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
          path: "tab/:tabId",
          // Downloads the page's code (and TabUI) the first time a tab opens.
          lazy: () => import("./pages/TabPage"),
        },
        { path: "search", Component: SearchPage, loader: searchLoader },
        { path: "settings", Component: SettingsPage },
        { path: "credits", Component: CreditsPage },
        ...(ACCOUNTS_ENABLED ? accountRoutes : []),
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
