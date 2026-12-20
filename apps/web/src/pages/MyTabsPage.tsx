import { useRef, useState } from "react";
import {
  Form,
  Link,
  redirect,
  useActionData,
  useFetcher,
  useLoaderData,
  useRevalidator,
  useRouteLoaderData,
  useSubmit,
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
} from "react-router";
import { TRASH_FETCHER_KEY } from "../components/TabCard";
import { TabList } from "../components/TabList";
import {
  PAGE_BUTTON_CLASS,
  PRIMARY_BUTTON_CLASS,
  SortSelect,
  StorageLists,
  TabsPageLayout,
} from "../components/TabsPageLayout";
import {
  TAB_SORTS,
  createTab,
  listTabs,
  listTrash,
  moveAllToAccount,
  moveTab,
  moveToAccount,
  restoreTab,
  trashTab,
  updateTab,
  type TabChanges,
  type TabSort,
  type TabStorage,
  type TabSummary,
} from "../data/tabs";
import { ApiError } from "../data/api";
import { isMovePromptDone, setMovePromptDone } from "../data/movePrompt";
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
  const [tabs, trash] = await Promise.all([listTabs(sort), listTrash()]);
  const trashCount = trash.local.length + (trash.cloud?.length ?? 0);
  return { ...tabs, sort, trashCount };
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
      await trashTab(storage, id);
      // For the "Moved to the trash" notice and its Undo button.
      return {
        outcome: "trashed",
        tab: { id, storage, title: String(form.get("title")) },
      } as const;
    case "restore":
      await restoreTab(storage, id);
      return { outcome: "restored" } as const;
    case "move-to-account":
      try {
        await moveToAccount(id);
      } catch (error) {
        // For example, the tab is too big for the server.
        if (!(error instanceof ApiError)) throw error;
        return { outcome: "move-error", error: error.message } as const;
      }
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
  const { local, cloud, cloudError, sort, trashCount } =
    useLoaderData<typeof myTabsLoader>();
  // The layout's loader data: who's logged in. "root" is its route id.
  const user = useRouteLoaderData<typeof rootLoader>("root")?.user ?? null;
  // While logged in, new and imported tabs go to the account.
  const newTabStorage: TabStorage = cloud ? "cloud" : "local";
  // What the last import returned, if it didn't open the new tab. Cleared by
  // the next form submission, such as "New tab".
  const actionData = useActionData<typeof myTabsAction>();
  const submit = useSubmit();
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <TabsPageLayout
      page="tabs"
      trashCount={trashCount}
      cloudCount={cloud?.length ?? 0}
      localCount={local.length}
      actions={
        <>
          <SortSelect value={sort} labels={SORT_LABELS} />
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
                className={PAGE_BUTTON_CLASS}
              >
                Import
              </button>
            </Form>
            <Form method="post">
              <input type="hidden" name="intent" value="create" />
              <input type="hidden" name="storage" value={newTabStorage} />
              <button type="submit" className={PRIMARY_BUTTON_CLASS}>
                New tab
              </button>
            </Form>
          </div>
        </>
      }
    >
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

      {user && cloud && local.length > 0 && (
        // `key`: a different account gets its own answer.
        <MoveAllPrompt key={user.id} userId={user.id} count={local.length} />
      )}

      <StorageLists
        local={local}
        cloud={cloud}
        cloudError={cloudError}
        render={(tabs, storage, description) => (
          <TabSection
            description={description}
            tabs={tabs}
            storage={storage}
            canReorder={sort === "custom"}
            empty={
              storage === "local"
                ? "No tabs yet. Create one to get started."
                : "No tabs in your account yet. Create one to get started."
            }
          />
        )}
      />
      <TrashedNotice />
    </TabsPageLayout>
  );
}

/**
 * Offers to move this browser's tabs into the account, once per account in
 * this browser: after "Move all" or "Not now", it doesn't come back. After a
 * failed move, it stays, so the rest can be moved with another try.
 */
function MoveAllPrompt({ userId, count }: { userId: string; count: number }) {
  const revalidator = useRevalidator();
  // Read from localStorage on the first render only.
  const [isDone, setIsDone] = useState(() => isMovePromptDone(userId));
  const [progress, setProgress] = useState<{ done: number; total: number }>();
  const [error, setError] = useState<string>();

  if (isDone) return null;

  function finish() {
    setMovePromptDone(userId);
    setIsDone(true);
  }

  // Not a route action: an action can't show progress while it runs.
  async function moveAll() {
    setError(undefined);
    try {
      await moveAllToAccount((done, total) => setProgress({ done, total }));
      finish();
    } catch (caught) {
      console.error("Moving the tabs failed:", caught);
      setError(
        caught instanceof ApiError ? caught.message : "Something went wrong.",
      );
    } finally {
      setProgress(undefined);
      // Load the lists again, so they show which tabs moved.
      await revalidator.revalidate();
    }
  }

  return (
    <div className="flex flex-col gap-3 rounded-md border border-border p-4">
      <p>
        <strong>
          You have {count === 1 ? "1 tab" : `${count} tabs`} on this device.
        </strong>{" "}
        {count === 1
          ? "Move it to your account to open it on any device. It'll be saved there instead of in this browser."
          : "Move them to your account to open them on any device. They'll be saved there instead of in this browser."}
      </p>
      {error && (
        <p role="alert" className="text-danger">
          Couldn't move every tab: {error} The tabs that weren't moved are still
          on this device.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="button"
          disabled={progress !== undefined}
          onClick={() => void moveAll()}
          className={PRIMARY_BUTTON_CLASS}
        >
          {error ? "Try again" : "Move all"}
        </button>
        <button
          type="button"
          disabled={progress !== undefined}
          onClick={finish}
          className={cn(PAGE_BUTTON_CLASS, "disabled:opacity-50")}
        >
          Not now
        </button>
        {/* `role="status"` makes screen readers announce the progress. */}
        <p role="status" className="text-sm text-muted">
          {progress && `Moving ${progress.done + 1} of ${progress.total}…`}
        </p>
      </div>
    </div>
  );
}

/**
 * "Moved to the trash", with Undo, after a card's Delete button. Stays until
 * Undo, Close, or the next delete.
 */
function TrashedNotice() {
  // The same fetcher the cards' Delete buttons use (see TabCard). Undo goes
  // through it too, which replaces its data and so hides the notice.
  const fetcher = useFetcher<typeof myTabsAction>({ key: TRASH_FETCHER_KEY });
  // The answer the user closed, so the notice stays hidden for it.
  const [closed, setClosed] = useState<unknown>(null);
  const answer = fetcher.data;
  const trashed = answer?.outcome === "trashed" && answer !== closed;

  return (
    // Always in the page, so screen readers announce what appears in it.
    <div
      role="status"
      className="fixed bottom-4 left-1/2 z-20 -translate-x-1/2 px-4"
    >
      {trashed && (
        <div
          className={cn(
            "flex items-center gap-3 rounded-md border border-border",
            "bg-surface py-2 pr-2 pl-4 shadow-lg",
          )}
        >
          <p className="line-clamp-1 break-all">
            Moved <strong>{answer.tab.title}</strong> to the trash
          </p>
          <button
            type="button"
            onClick={() =>
              void fetcher.submit(
                {
                  intent: "restore",
                  id: answer.tab.id,
                  storage: answer.tab.storage,
                },
                { method: "post" },
              )
            }
            className={cn(
              "rounded-md px-2 py-1 font-medium text-accent",
              "transition-colors hover:bg-hover",
            )}
          >
            Undo
          </button>
          <button
            type="button"
            aria-label="Close"
            onClick={() => setClosed(answer)}
            className={cn(
              "rounded-md px-2 py-1 text-muted",
              "transition-colors hover:bg-hover hover:text-fg",
            )}
          >
            ✕
          </button>
        </div>
      )}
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
  // While a tab is being moved to the trash, it's hidden right away, before
  // the list is loaded again.
  const trashFetcher = useFetcher({ key: TRASH_FETCHER_KEY });
  const trashingId =
    trashFetcher.formData?.get("intent") === "delete"
      ? trashFetcher.formData.get("id")
      : null;
  const shown = tabs.filter((tab) => tab.id !== trashingId);

  function moveTabTo(id: string, toIndex: number) {
    void moveFetcher.submit(
      { intent: "move", id, storage, toIndex },
      { method: "post" },
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {description && <p className="text-sm text-muted">{description}</p>}
      {shown.length === 0 ? (
        <p className="text-muted">{empty}</p>
      ) : (
        <TabList tabs={shown} canReorder={canReorder} onMove={moveTabTo} />
      )}
    </div>
  );
}
