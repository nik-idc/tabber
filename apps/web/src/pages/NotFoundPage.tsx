import { Link } from "react-router";

export function NotFoundPage() {
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-2 p-6">
      <h1 className="text-2xl font-bold">Page not found</h1>
      <Link to="/" className="text-accent hover:underline">
        Go home
      </Link>
    </div>
  );
}
