import { Link, Outlet } from "react-router";

export function RootLayout() {
  return (
    <div className="min-h-screen">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-14 max-w-6xl items-center px-6">
          <Link
            to="/"
            className="text-lg font-semibold transition-colors hover:text-accent"
          >
            Tabber
          </Link>
        </div>
      </header>
      <main className="mx-auto max-w-6xl p-6">
        <Outlet />
      </main>
    </div>
  );
}
