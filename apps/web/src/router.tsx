import { createBrowserRouter, redirect } from "react-router";
import { RootLayout } from "./layouts/RootLayout";
import { MyTabsPage, myTabsAction, myTabsLoader } from "./pages/MyTabsPage";
import { NotFoundPage } from "./pages/NotFoundPage";

export const router = createBrowserRouter([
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
      { path: "*", Component: NotFoundPage },
    ],
  },
]);
