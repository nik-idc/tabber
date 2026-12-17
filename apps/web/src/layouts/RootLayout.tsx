import { Link, NavLink, Outlet } from "react-router";
import { SearchBox } from "../components/SearchBox";
import { cn } from "../utils/cn";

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
  return (
    <div className="min-h-screen">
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
              <NavLink to="/me" className={navLinkClass}>
                My tabs
              </NavLink>
            </nav>
          </div>
          <SearchBox />
          <nav aria-label="More" className="flex justify-end gap-4 sm:gap-6">
            <NavLink to="/settings" className={navLinkClass}>
              Settings
            </NavLink>
            <NavLink to="/credits" className={navLinkClass}>
              Credits
            </NavLink>
          </nav>
        </div>
      </header>
      {/* Each page sets its own width and padding. */}
      <main>
        <Outlet />
      </main>
    </div>
  );
}
