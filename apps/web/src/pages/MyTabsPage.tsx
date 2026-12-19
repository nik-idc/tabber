import { useRef } from "react";
import {
  Form,
  Link,
  redirect,
  useActionData,
  useFetcher,
  useLoaderData,
  useRouteLoaderData,
  useSearchParams,
  useSubmit,
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
} from "react-router";
import { TabList } from "../components/TabList";
import { TabStrip } from "../components/TabStrip";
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
  type TabStorage,
  type TabSummary,
} from "../data/tabs";
import { TAB_FILE_ACCEPT, TabFileError, readTabFile } from "../files/tabFiles";
import type { rootLoader } from "../layouts/RootLayout";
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
  return { ...(await listTabs(sort)), sort };
}

/**
 * Handles the page's form submissions. After it finishes, React Router runs
 * the loader again, so the page always shows fresh data.
 */
export async function myTabsAction({ request }: ActionFunctionArgs) {
  const form = await request.formData();
  const intent = form.get("intent");
  const id = String(form.get("id"));
  // Every form says which list it's about: this browser's or the account's.
  const storage: TabStorage =
    form.get("storage") === "cloud" ? "cloud" : "local";

  switch (intent) {
    case "create": {
      await createTab(storage);
      // While logged in, the new tab is in the account. Show that list, in
      // case "On this device" was open.
      const url = new URL(request.url);
      url.searchParams.delete("list");
      return redirect(url.pathname + url.search);
    }
    case "update": {
      // Only the fields that were sent change.
      const changes: TabChanges = {};
      if (form.has("title")) changes.title = String(form.get("title"));
      if (form.has("artist")) changes.artist = String(form.get("artist"));
      await updateTab(storage, id, changes);
      break;
    }
    case "move":
      await moveTab(storage, id, Number(form.get("toIndex")));
      break;
    case "delete":
      await deleteTab(storage, id);
      break;
    case "import":
      return importTab(storage, form.get("file"));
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
async function importTab(storage: TabStorage, file: FormDataEntryValue | null) {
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

  const tab = await createTab(storage, result.score);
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
  const { local, cloud, cloudError, sort } =
    useLoaderData<typeof myTabsLoader>();
  // The layout's loader data: who's logged in. "root" is its route id.
  const user = useRouteLoaderData<typeof rootLoader>("root")?.user ?? null;
  // While logged in, new and imported tabs go to the account.
  const newTabStorage: TabStorage = cloud ? "cloud" : "local";
  const [searchParams, setSearchParams] = useSearchParams();
  // Which list shows while logged in. In the URL, like the sort.
  const list = searchParams.get("list") === "device" ? "device" : "account";
  // What the last import returned, if it didn't open the new tab. Cleared by
  // the next form submission, such as "New tab".
  const actionData = useActionData<typeof myTabsAction>();
  const submit = useSubmit();
  const fileInputRef = useRef<HTMLInputElement>(null);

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
                    (params) => {
                      params.set("sort", event.target.value);
                      return params;
                    },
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
                <input type="hidden" name="storage" value={newTabStorage} />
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
                <input type="hidden" name="storage" value={newTabStorage} />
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

        {cloud && local.length > 0 ? (
          // Tabs to switch between the two lists. The "On this device" tab
          // only exists when there's something in it.
          <TabStrip
            label="Where the tabs are stored"
            items={[
              { key: "account", label: `In your account (${cloud.length})` },
              { key: "device", label: `On this device (${local.length})` },
            ]}
            selected={list}
            onSelect={(key) =>
              setSearchParams(
                (params) => {
                  params.set("list", key);
                  return params;
                },
                { replace: true },
              )
            }
          >
            {/*
              Both lists have a line of text above them, so the cards don't
              jump up or down when switching.
            */}
            {list === "account" ? (
              <TabSection
                description="Saved in your account, on every device you log in on."
                tabs={cloud}
                storage="cloud"
                canReorder={sort === "custom"}
                empty="No tabs in your account yet. Create one to get started."
              />
            ) : (
              <TabSection
                description="Only in this browser, not in your account."
                tabs={local}
                storage="local"
                canReorder={sort === "custom"}
              />
            )}
          </TabStrip>
        ) : cloud ? (
          <TabSection
            tabs={cloud}
            storage="cloud"
            canReorder={sort === "custom"}
            empty="No tabs in your account yet. Create one to get started."
          />
        ) : (
          <>
            {cloudError && (
              <p role="alert" className="text-danger">
                Couldn't load the tabs in your account: {cloudError} Only the
                tabs on this device are shown.
              </p>
            )}
            <TabSection
              tabs={local}
              storage="local"
              canReorder={sort === "custom"}
              empty="No tabs yet. Create one to get started."
            />
          </>
        )}
      </section>

      <UserCard
        user={user}
        cloudCount={cloud?.length ?? 0}
        localCount={local.length}
      />
    </div>
  );
}

/**
 * One list of tabs: the account's or this browser's. Tabs only move within
 * their own list.
 */
function TabSection({
  description,
  tabs,
  storage,
  canReorder,
  empty,
}: {
  description?: string;
  tabs: TabSummary[];
  storage: TabStorage;
  canReorder: boolean;
  /** Shown when the list is empty. */
  empty?: string;
}) {
  const moveFetcher = useFetcher();

  function moveTabTo(id: string, toIndex: number) {
    void moveFetcher.submit(
      { intent: "move", id, storage, toIndex },
      { method: "post" },
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {description && <p className="text-sm text-muted">{description}</p>}
      {tabs.length === 0 ? (
        <p className="text-muted">{empty}</p>
      ) : (
        <TabList tabs={tabs} canReorder={canReorder} onMove={moveTabTo} />
      )}
    </div>
  );
}
