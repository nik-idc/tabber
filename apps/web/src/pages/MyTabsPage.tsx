import { useRef } from "react";
import {
  Form,
  Link,
  redirect,
  useActionData,
  useFetcher,
  useLoaderData,
  useSearchParams,
  useSubmit,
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
import { TAB_FILE_ACCEPT, TabFileError, readTabFile } from "../files/tabFiles";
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
    case "import":
      return importTab(form.get("file"));
    default:
      throw new Error(`Unknown intent: ${String(intent)}`);
  }
  return null;
}

/**
 * Creates a tab from an imported file. A clean import opens the new tab. If
 * something was left out, or the file can't be read, the page stays and
 * shows why.
 */
async function importTab(file: FormDataEntryValue | null) {
  if (!(file instanceof File) || file.size === 0) {
    return { outcome: "error", error: "Choose a file to import." } as const;
  }

  let result;
  try {
    result = await readTabFile(file);
  } catch (error) {
    if (error instanceof TabFileError) {
      return { outcome: "error", error: error.message } as const;
    }
    throw error;
  }

  const tab = await createTab(result.score);
  if (result.warnings.length === 0) {
    return redirect(`/tab/${tab.id}`);
  }
  return {
    outcome: "warnings",
    imported: tab,
    warnings: result.warnings,
  } as const;
}

export function MyTabsPage() {
  const { tabs, sort } = useLoaderData<typeof myTabsLoader>();
  const [, setSearchParams] = useSearchParams();
  const moveFetcher = useFetcher();
  // What the last import returned, if it didn't open the new tab. Cleared by
  // the next form submission, such as "New tab".
  const actionData = useActionData<typeof myTabsAction>();
  const submit = useSubmit();
  const fileInputRef = useRef<HTMLInputElement>(null);

  function moveTabTo(id: string, toIndex: number) {
    void moveFetcher.submit(
      { intent: "move", id, toIndex },
      { method: "post" },
    );
  }

  return (
    // On narrow screens, the user card goes below the tabs.
    <div
      className={cn(
        "mx-auto flex max-w-6xl flex-col gap-8 p-4 sm:p-6",
        "md:flex-row md:items-start md:justify-between",
      )}
    >
      <section className="flex flex-1 flex-col gap-4">
        {/* `flex-wrap` moves what doesn't fit to the next line. */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-2xl font-bold">My tabs</h1>
          <div className="flex flex-wrap items-center gap-4">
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
                className={cn(
                  "rounded-md border border-border bg-surface px-2 py-1.5",
                  "text-base text-fg",
                )}
              >
                {TAB_SORTS.map((option) => (
                  <option key={option} value={option}>
                    {SORT_LABELS[option]}
                  </option>
                ))}
              </select>
            </label>
            {/* Grouped, so the two buttons wrap together. */}
            <div className="flex items-center gap-4">
              {/*
              The file input is hidden; the button opens its file picker.
              Picking a file sends the form right away. `multipart/form-data`
              is the encoding that can carry a file.
            */}
              <Form method="post" encType="multipart/form-data">
                <input type="hidden" name="intent" value="import" />
                <input
                  ref={fileInputRef}
                  type="file"
                  name="file"
                  accept={TAB_FILE_ACCEPT}
                  hidden
                  onChange={(event) => {
                    void submit(event.currentTarget.form);
                    // Lets you pick the same file again after an error.
                    event.currentTarget.value = "";
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className={cn(
                    "rounded-md border border-border px-3 py-1.5 font-medium",
                    "cursor-pointer transition-colors hover:bg-surface",
                  )}
                >
                  Import
                </button>
              </Form>
              <Form method="post">
                <input type="hidden" name="intent" value="create" />
                <button
                  type="submit"
                  className={cn(
                    // The invisible border makes it as tall as Import.
                    "rounded-md border border-transparent bg-accent px-3 py-1.5",
                    "cursor-pointer font-medium text-page",
                    "transition-opacity hover:opacity-90",
                  )}
                >
                  New tab
                </button>
              </Form>
            </div>
          </div>
        </div>

        {actionData?.outcome === "error" && (
          <p role="alert" className="text-danger">
            {actionData.error}
          </p>
        )}
        {actionData?.outcome === "warnings" && (
          <div
            role="status"
            className="flex flex-col gap-2 rounded-md border border-border p-4"
          >
            <p>
              Imported <strong>{actionData.imported.title}</strong>, but some of
              it was left out:
            </p>
            <ul className="list-disc pl-6 text-sm text-muted">
              {actionData.warnings.map((warning) => (
                <li key={warning}>{warning}</li>
              ))}
            </ul>
            <Link
              to={`/tab/${actionData.imported.id}`}
              className="self-start text-accent hover:underline"
            >
              Open {actionData.imported.title}
            </Link>
          </div>
        )}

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
