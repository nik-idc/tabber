import { createBrowserRouter, redirect } from "react-router";
import { RootLayout } from "./layouts/RootLayout";
import { CreditsPage } from "./pages/CreditsPage";
import { MyTabsPage, myTabsAction, myTabsLoader } from "./pages/MyTabsPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { SearchPage, searchLoader } from "./pages/SearchPage";
import { SettingsPage } from "./pages/SettingsPage";

export const router = createBrowserRouter(
  [
    {
      path: "/",
      Component: RootLayout,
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
