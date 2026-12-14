import { Link, NavLink, Outlet } from "react-router";
import { cn } from "../utils/cn";

/**
 * A NavLink knows when its page is open. It then marks itself with
 * `aria-current="page"` and passes `isActive` to `className`.
 */
function navLinkClass({ isActive }: { isActive: boolean }) {
  return cn(
    "text-sm transition-colors hover:text-fg",
    isActive ? "text-fg" : "text-muted",
  );
}

export function RootLayout() {
  return (
    <div className="min-h-screen">
      <header className="h-header border-b border-border bg-surface">
        <div className="mx-auto flex h-full max-w-6xl items-center gap-6 px-6">
          <Link
            to="/"
            className="text-lg font-semibold transition-colors hover:text-accent"
          >
            Tabber
          </Link>
          {/* `flex-1` fills the row, so `ml-auto` pushes the rest right. */}
          <nav className="flex flex-1 gap-6">
            <NavLink to="/me" className={navLinkClass}>
              My tabs
            </NavLink>
            <NavLink
              to="/settings"
              className={(state) => cn(navLinkClass(state), "ml-auto")}
            >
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
