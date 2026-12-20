import {
  Link,
  NavLink,
  Outlet,
  redirect,
  useLoaderData,
  useMatch,
} from "react-router";
import { AccountMenu } from "../components/AccountMenu";
import { SearchBox } from "../components/SearchBox";
import { ACCOUNTS_ENABLED } from "../config";
import { getCurrentUser, logOut } from "../data/account";
import { cn } from "../utils/cn";

/**
 * Runs before every page's first render, and again after each form action,
 * so the header always knows who's logged in.
 */
export async function rootLoader() {
  return { user: await getCurrentUser() };
}

export async function logoutAction() {
  await logOut();
  return redirect("/me");
}

/**
 * A NavLink knows when its page is open. It then marks itself with
 * `aria-current="page"` and passes `isActive` to `className`.
 */
function navLinkClass({ isActive }: { isActive: boolean }) {
  return cn(
    "text-sm whitespace-nowrap transition-colors hover:text-fg",
    isActive ? "text-fg" : "text-muted",
  );
}

export function RootLayout() {
  const { user } = useLoaderData<typeof rootLoader>();
  // Non-null while the trash page is open.
  const isTrashOpen = useMatch("/trash") !== null;

  return (
    // A column as tall as the screen: the footer sits at the bottom even on
    // short pages.
    <div className="flex min-h-screen flex-col">
      {/*
        `z-30` keeps the search suggestions, which hang below the header, on
        top of the page, including the tab editor.
      */}
      <header className="relative z-30 h-header border-b border-border bg-surface">
        {/*
          Three columns: the outer two share the leftover space equally, so
          the search box in the middle stays centered whatever is beside it.
        */}
        <div className="mx-auto grid h-full max-w-6xl grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 sm:gap-6 sm:px-6">
          <div className="flex items-center gap-4 sm:gap-6">
            <Link
              to="/"
              className="text-lg font-semibold transition-colors hover:text-accent"
            >
              Tabber
            </Link>
            <nav aria-label="Main">
              {/*
                The trash is part of the tabs pages (it shares their layout),
                so the link stays highlighted there too.
              */}
              <NavLink
                to="/me"
                className={({ isActive }) =>
                  navLinkClass({ isActive: isActive || isTrashOpen })
                }
              >
                Tabs
              </NavLink>
            </nav>
          </div>
          <SearchBox />
          <nav
            aria-label="More"
            className="flex items-center justify-end gap-4 sm:gap-6"
          >
            <NavLink to="/settings" className={navLinkClass}>
              Settings
            </NavLink>
            {ACCOUNTS_ENABLED &&
              (user ? (
                <AccountMenu username={user.username} />
              ) : (
                <NavLink to="/login" className={navLinkClass}>
                  Log in
                </NavLink>
              ))}
          </nav>
        </div>
      </header>
      {/* Each page sets its own width and padding. */}
      <main className="flex-1">
        <Outlet />
      </main>
      {/*
        On the tab page, which fills the screen, the footer is below the fold:
        scroll down to see it.
      */}
      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-6xl gap-6 px-4 py-4 sm:px-6">
          <Link
            to="/credits"
            className="text-sm text-muted transition-colors hover:text-fg"
          >
            Credits
          </Link>
        </div>
      </footer>
    </div>
  );
}
