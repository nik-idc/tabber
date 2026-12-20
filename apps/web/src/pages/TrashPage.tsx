import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  useFetcher,
  useLoaderData,
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
} from "react-router";
import { Confirm } from "../components/Confirm";
import {
  PAGE_BUTTON_CLASS,
  SortSelect,
  StorageLists,
  TabsPageLayout,
  useShownStorage,
} from "../components/TabsPageLayout";
import {
  TRASH_SORTS,
  deleteForever,
  emptyTrash,
  listTabs,
  listTrash,
  restoreAll,
  restoreTab,
  type TabStorage,
  type TrashSort,
  type TrashedTab,
} from "../data/tabs";
import { cn } from "../utils/cn";
import { deletionText } from "../utils/trash";

const SORT_LABELS: Record<TrashSort, string> = {
  deleted: "Last deleted",
  title: "Title A–Z",
};

export async function trashLoader({ request }: LoaderFunctionArgs) {
  const param = new URL(request.url).searchParams.get("sort");
  const sort = TRASH_SORTS.find((s) => s === param) ?? "deleted";
  // The other tabs too, for the counts on the user card.
  const [trash, tabs] = await Promise.all([listTrash(sort), listTabs()]);
  return {
    ...trash,
    sort,
    cloudCount: tabs.cloud?.length ?? 0,
    localCount: tabs.local.length,
  };
}

export async function trashAction({ request }: ActionFunctionArgs) {
  const form = await request.formData();
  const intent = form.get("intent");
  const id = String(form.get("id"));
  const storage: TabStorage =
    form.get("storage") === "cloud" ? "cloud" : "local";

  switch (intent) {
    case "restore":
      await restoreTab(storage, id);
      break;
    case "delete-forever":
      await deleteForever(storage, id);
      break;
    case "restore-all":
      await restoreAll(storage);
      break;
    case "delete-all":
      await emptyTrash(storage);
      break;
    default:
      throw new Error(`Unknown intent: ${String(intent)}`);
  }
  return null;
}

/** The look of the small buttons on trash cards. */
const BUTTON_CLASS = cn(
  "rounded-md px-2 py-1 text-sm transition-colors hover:bg-surface-alt",
);

export function TrashPage() {
  const { local, cloud, cloudError, sort, cloudCount, localCount } =
    useLoaderData<typeof trashLoader>();
  // "Restore all" and "Delete all" act on the list on screen.
  const storage = useShownStorage(cloud, local);
  const shown = storage === "cloud" ? (cloud ?? []) : local;

  return (
    <TabsPageLayout
      page="trash"
      trashCount={local.length + (cloud?.length ?? 0)}
      cloudCount={cloudCount}
      localCount={localCount}
      actions={
        <>
          <SortSelect value={sort} labels={SORT_LABELS} />
          {shown.length > 0 && (
            // `key`: switching lists closes an open "Delete all?" prompt.
            <AllTabsButtons
              key={storage}
              storage={storage}
              count={shown.length}
            />
          )}
        </>
      }
    >
      <StorageLists
        local={local}
        cloud={cloud}
        cloudError={cloudError}
        render={(tabs, _storage, description) => (
          <TrashSection description={description} tabs={tabs} />
        )}
      />
    </TabsPageLayout>
  );
}

/**
 * "Restore all" and "Delete all", for one trash. "Delete all" asks first,
 * in place of the two buttons.
 */
function AllTabsButtons({
  storage,
  count,
}: {
  storage: TabStorage;
  count: number;
}) {
  const fetcher = useFetcher();
  const [isConfirming, setIsConfirming] = useState(false);
  const deleteButtonRef = useRef<HTMLButtonElement>(null);

  function submit(intent: "restore-all" | "delete-all") {
    void fetcher.submit({ intent, storage }, { method: "post" });
  }

  function cancel() {
    // flushSync shows the buttons again right away, so one can take focus.
    flushSync(() => setIsConfirming(false));
    deleteButtonRef.current?.focus();
  }

  if (isConfirming) {
    return (
      <Confirm
        layout="row"
        message={
          count === 1
            ? "Delete 1 tab forever?"
            : `Delete ${count} tabs forever?`
        }
        danger
        onYes={() => {
          setIsConfirming(false);
          submit("delete-all");
        }}
        onNo={cancel}
      />
    );
  }
  return (
    // Grouped, so the two buttons wrap together.
    <div className="flex items-center gap-4">
      <button
        type="button"
        onClick={() => submit("restore-all")}
        className={PAGE_BUTTON_CLASS}
      >
        Restore all
      </button>
      <button
        ref={deleteButtonRef}
        type="button"
        onClick={() => setIsConfirming(true)}
        className={cn(PAGE_BUTTON_CLASS, "text-danger")}
      >
        Delete all
      </button>
    </div>
  );
}

/** One trash: the account's or this browser's. */
function TrashSection({
  description,
  tabs,
}: {
  description?: string;
  tabs: TrashedTab[];
}) {
  return (
    <div className="flex flex-col gap-3">
      {description && <p className="text-sm text-muted">{description}</p>}
      {tabs.length === 0 ? (
        <p className="text-muted">
          The trash is empty. Deleted tabs stay here for 30 days.
        </p>
      ) : (
        <ul className="flex flex-wrap gap-4">
          {tabs.map((tab) => (
            <li key={tab.id} className="w-full sm:w-56">
              <TrashCard tab={tab} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function TrashCard({ tab }: { tab: TrashedTab }) {
  const fetcher = useFetcher();
  const [isConfirming, setIsConfirming] = useState(false);
  const deleteButtonRef = useRef<HTMLButtonElement>(null);

  function submit(intent: "restore" | "delete-forever") {
    void fetcher.submit(
      { intent, id: tab.id, storage: tab.storage },
      { method: "post" },
    );
  }

  function cancel() {
    flushSync(() => setIsConfirming(false));
    deleteButtonRef.current?.focus();
  }

  return (
    <article
      className={cn(
        "relative h-full rounded-md border border-border bg-surface",
        // Hidden while it's being restored or deleted.
        fetcher.state !== "idle" && "hidden",
      )}
    >
      {/* `inert`: unclickable while the prompt covers it. */}
      <div inert={isConfirming} className="flex h-full flex-col gap-1 p-4">
        <p className="line-clamp-1 text-sm break-all text-muted">
          {tab.artist || "Unknown artist"}
        </p>
        <h2 className="line-clamp-2 font-medium break-words">{tab.title}</h2>
        <p className="text-xs text-muted">{deletionText(tab.deletedAt)}</p>
        <div className="mt-auto flex justify-between pt-2">
          <button
            type="button"
            onClick={() => submit("restore")}
            className={BUTTON_CLASS}
          >
            Restore
          </button>
          <button
            ref={deleteButtonRef}
            type="button"
            onClick={() => setIsConfirming(true)}
            className={cn(BUTTON_CLASS, "text-danger")}
          >
            Delete forever
          </button>
        </div>
      </div>
      {isConfirming && (
        <Confirm
          message={`Delete "${tab.title}" forever?`}
          danger
          onYes={() => submit("delete-forever")}
          onNo={cancel}
          className="absolute inset-0 rounded-md bg-inherit p-4"
        />
      )}
    </article>
  );
}
