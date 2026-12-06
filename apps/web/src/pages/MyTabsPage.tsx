import {
  Form,
  useFetcher,
  useLoaderData,
  useSearchParams,
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
} from "react-router";
import { TabList } from "../components/TabList";
import { UserCard } from "../components/UserCard";
import {
  TAB_SORTS,
  createTab,
  deleteTab,
  listTabs,
  moveTab,
  updateTab,
  type TabChanges,
  type TabSort,
} from "../data/tabs";
import { cn } from "../utils/cn";

const SORT_LABELS: Record<TabSort, string> = {
  custom: "Custom order",
  edited: "Last edited",
  title: "Title A–Z",
  artist: "Artist A–Z",
};

/** Runs before the page shows. The page reads the result with useLoaderData. */
export async function myTabsLoader({ request }: LoaderFunctionArgs) {
  // The sort is in the URL (`/me?sort=title`), so it survives reloads and can
  // be bookmarked. Anything unknown falls back to the custom order.
  const param = new URL(request.url).searchParams.get("sort");
  const sort = TAB_SORTS.find((s) => s === param) ?? "custom";
  return { tabs: await listTabs(sort), sort };
}

/**
 * Handles the page's form submissions. After it finishes, React Router runs
 * the loader again, so the page always shows fresh data.
 */
export async function myTabsAction({ request }: ActionFunctionArgs) {
  const form = await request.formData();
  const intent = form.get("intent");
  const id = String(form.get("id"));

  switch (intent) {
    case "create":
      await createTab();
      break;
    case "update": {
      // Only the fields that were sent change.
      const changes: TabChanges = {};
      if (form.has("title")) changes.title = String(form.get("title"));
      if (form.has("artist")) changes.artist = String(form.get("artist"));
      await updateTab(id, changes);
      break;
    }
    case "move":
      await moveTab(id, Number(form.get("toIndex")));
      break;
    case "delete":
      await deleteTab(id);
      break;
    default:
      throw new Error(`Unknown intent: ${String(intent)}`);
  }
  return null;
}

export function MyTabsPage() {
  const { tabs, sort } = useLoaderData<typeof myTabsLoader>();
  const [, setSearchParams] = useSearchParams();
  const moveFetcher = useFetcher();

  function moveTabTo(id: string, toIndex: number) {
    void moveFetcher.submit(
      { intent: "move", id, toIndex },
      { method: "post" },
    );
  }

  return (
    <div className="flex items-start justify-between gap-8">
      <section className="flex flex-1 flex-col gap-4">
        <div className="flex items-center justify-between gap-4">
          <h1 className="text-2xl font-bold">My tabs</h1>
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2 text-sm text-muted">
              Sort by
              <select
                value={sort}
                // Changing the URL's `?sort=` reruns the loader. `replace`
                // swaps the history entry, so Back doesn't step through every
                // sort you tried.
                onChange={(event) =>
                  setSearchParams(
                    { sort: event.target.value },
                    { replace: true },
                  )
                }
                className="rounded-md border border-border bg-surface px-2 py-1.5 text-fg"
              >
                {TAB_SORTS.map((option) => (
                  <option key={option} value={option}>
                    {SORT_LABELS[option]}
                  </option>
                ))}
              </select>
            </label>
            <Form method="post">
              <input type="hidden" name="intent" value="create" />
              <button
                type="submit"
                className={cn(
                  "rounded-md bg-accent px-3 py-1.5 font-medium text-page",
                  "transition-opacity hover:opacity-90",
                )}
              >
                New tab
              </button>
            </Form>
          </div>
        </div>

        {tabs.length === 0 ? (
          <p className="text-muted">No tabs yet. Create one to get started.</p>
        ) : (
          <TabList
            tabs={tabs}
            canReorder={sort === "custom"}
            onMove={moveTabTo}
          />
        )}
      </section>

      <UserCard tabCount={tabs.length} />
    </div>
  );
}
