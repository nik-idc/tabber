import { Link, useLoaderData, type LoaderFunctionArgs } from "react-router";
import { searchTabs } from "../data/tabs";
import { cn } from "../utils/cn";

/**
 * The query is in the URL (`/search?q=sandman`), so a search can be
 * bookmarked, shared, and reloaded. The header's search box sends it here.
 */
export async function searchLoader({ request }: LoaderFunctionArgs) {
  const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  return { query, tabs: await searchTabs(query) };
}

export function SearchPage() {
  const { query, tabs } = useLoaderData<typeof searchLoader>();

  if (query === "") {
    return (
      <div className="mx-auto flex max-w-3xl flex-col gap-2 p-6">
        <h1 className="text-2xl font-bold">Search</h1>
        <p className="text-muted">
          Type a title or an artist in the search box above.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4 p-6">
      <h1 className="text-2xl font-bold">Results for “{query}”</h1>
      {tabs.length === 0 ? (
        <p className="text-muted">No tabs match your search.</p>
      ) : (
        <>
          <p className="text-sm text-muted">
            {tabs.length === 1 ? "1 tab" : `${tabs.length} tabs`}
          </p>
          {/*
            Plain links, not the editable cards from My tabs: in Phase 2,
            results also include other people's tabs, which you can't edit.
          */}
          <ul className="flex flex-col gap-2">
            {tabs.map((tab) => (
              <li key={tab.id}>
                <Link
                  to={`/tab/${tab.id}`}
                  className={cn(
                    "flex items-baseline justify-between gap-4 px-4 py-3",
                    "rounded-md border border-border bg-surface",
                    "transition-colors hover:border-accent hover:bg-hover",
                  )}
                >
                  <span className="flex flex-col">
                    <span className="font-medium">{tab.title}</span>
                    <span className="text-sm text-muted">
                      {tab.artist || "Unknown artist"}
                    </span>
                  </span>
                  <span className="shrink-0 text-xs text-muted">
                    Edited {new Date(tab.updatedAt).toLocaleDateString()}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
