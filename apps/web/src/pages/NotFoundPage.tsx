import { Link } from "react-router";

export function NotFoundPage() {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-2xl font-bold">Page not found</h1>
      <Link to="/" className="text-accent hover:underline">
        Go home
      </Link>
    </div>
  );
}
