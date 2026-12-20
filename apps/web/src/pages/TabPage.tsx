// Loaded only when a tab is opened (see `lazy` in router.tsx), so TabUI isn't
// part of the download for other pages.
//
// The exports use React Router's fixed names (`loader`, `Component`, and so
// on), so the router can use this file as the route itself, without listing
// each part.

import { deserializeScore, type Score } from "@atikincode/tabui";
import { useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import {
  Form,
  Link,
  data,
  isRouteErrorResponse,
  useFetcher,
  useLoaderData,
  useNavigation,
  useRouteError,
  useRouteLoaderData,
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
  type ShouldRevalidateFunctionArgs,
} from "react-router";
import { Avatar } from "../components/Avatar";
import { Confirm } from "../components/Confirm";
import { TabEditor } from "../components/TabEditor";
import { VisibilityPicker } from "../components/VisibilityPicker";
import { ApiError } from "../data/api";
import {
  moveToAccount,
  openTab,
  restoreTab,
  scoreSaver,
  type OpenedTab,
} from "../data/tabs";
import { downloadTabFile } from "../files/tabFiles";
import { useAutosave, type SaveStatus } from "../hooks/useAutosave";
import type { rootLoader } from "../layouts/RootLayout";
import { cn } from "../utils/cn";
import { deletionText } from "../utils/trash";

const SAVE_STATUS_TEXT: Record<SaveStatus, string> = {
  saved: "Saved",
  saving: "Saving…",
  error: "Couldn't save",
  conflict: "This tab was changed somewhere else. Your changes aren't saved.",
};

const BUTTON_CLASS =
  "rounded-md border border-border px-2 py-1 transition-colors hover:bg-surface";

/** Runs before the page shows. The page reads the result with useLoaderData. */
export async function loader({ params }: LoaderFunctionArgs) {
  const tab = await openTab(params["tabId"] ?? "");
  if (tab === undefined) {
    // Shown by ErrorBoundary below.
    throw data(null, { status: 404 });
  }
  return { tab, score: deserializeScore(tab.score) };
}

/**
 * The page's forms: Restore, on a tab in the trash, and Move to account, on
 * a tab in this browser.
 */
export async function action({ request, params }: ActionFunctionArgs) {
  const form = await request.formData();
  const intent = form.get("intent");
  const id = params["tabId"] ?? "";

  switch (intent) {
    case "move-to-account":
      try {
        await moveToAccount(id);
      } catch (error) {
        // For example, the tab is too big for the server.
        if (!(error instanceof ApiError)) throw error;
        return { error: error.message };
      }
      break;
    case "restore":
      await restoreTab(form.get("storage") === "cloud" ? "cloud" : "local", id);
      break;
    default:
      throw new Error(`Unknown intent: ${String(intent)}`);
  }
  return null;
}

/**
 * Decides whether the loader runs again. By default it reruns after any
 * action, which would give TabEditor a new score and restart the editor,
 * losing undo history and the selection. Only reload for a different tab,
 * or after Restore, which turns the trashed tab back into an editable one.
 */
export function shouldRevalidate({
  currentParams,
  nextParams,
  formMethod,
}: ShouldRevalidateFunctionArgs) {
  return (
    currentParams["tabId"] !== nextParams["tabId"] || formMethod === "POST"
  );
}

export function Component() {
  const { tab, score } = useLoaderData<typeof loader>();
  if (tab.deletedAt) {
    return <TrashedTab key={tab.id} tab={tab} score={score} />;
  }
  // `key`: a different tab starts fresh, with its own saver and status. So
  // does a tab moved into the account: same id, but it saves to the server.
  const key = `${tab.storage}:${tab.id}`;
  return tab.canEdit ? (
    <EditableTab key={key} tab={tab} score={score} />
  ) : (
    <ReadOnlyTab key={key} tab={tab} score={score} />
  );
}

type TabProps = { tab: OpenedTab; score: Score };

/** Your own tab: edits are saved as you go. */
function EditableTab({ tab, score }: TabProps) {
  // One saver for as long as the tab is open: account tabs remember the
  // revision from one save to the next. `useState` with a function creates
  // it on the first render only.
  const [save] = useState(() => scoreSaver(tab));
  const { status, error, onEdit } = useAutosave(save, score);
  const isLoggedIn = Boolean(
    useRouteLoaderData<typeof rootLoader>("root")?.user,
  );

  return (
    <TabLayout
      editor={<TabEditor score={score} onEdit={onEdit} />}
      status={
        <>
          {/* `role="status"` makes screen readers announce changes. */}
          <p
            role="status"
            className={
              status === "error" || status === "conflict"
                ? "text-danger"
                : "text-muted"
            }
          >
            {SAVE_STATUS_TEXT[status]}
            {status === "error" && error && `: ${error}`}
          </p>
          {status === "conflict" && (
            // A full reload: the router keeps this page's data otherwise
            // (see shouldRevalidate).
            <button
              type="button"
              onClick={() => window.location.reload()}
              className={BUTTON_CLASS}
            >
              Reload
            </button>
          )}
        </>
      }
      actions={
        <>
          {tab.storage === "cloud" && (
            <VisibilityPicker tabId={tab.id} initial={tab.visibility} />
          )}
          {tab.storage === "local" && isLoggedIn && (
            // Only once every edit is saved in the browser, so the account
            // gets all of them.
            <MoveToAccount isReady={status === "saved"} />
          )}
          {/* Exports the score as it is in the editor, saved or not. */}
          <button
            type="button"
            onClick={() => void downloadTabFile(score, "tabui")}
            className={BUTTON_CLASS}
          >
            Export TabUI file
          </button>
          <button
            type="button"
            onClick={() => void downloadTabFile(score, "musicxml")}
            className={BUTTON_CLASS}
          >
            Export MusicXML
          </button>
        </>
      }
    />
  );
}

/** Someone else's tab, shared with a link: it can be read and played. */
function ReadOnlyTab({ tab, score }: TabProps) {
  return (
    <TabLayout
      editor={<TabEditor score={score} readOnly />}
      status={
        <p className="flex flex-wrap items-center gap-x-1 text-muted">
          View only
          {tab.storage === "cloud" && (
            <>
              {" · Shared by "}
              <Link
                to={`/u/${tab.ownerUsername}`}
                className="inline-flex items-center gap-1.5 text-fg hover:underline"
              >
                <Avatar
                  src={tab.ownerAvatarUrl}
                  shape="round"
                  className="size-5"
                />
                {tab.ownerUsername}
              </Link>
            </>
          )}
        </p>
      }
    />
  );
}

/**
 * Moves this browser's tab into the account, after asking. The page then
 * loads it again, from the account.
 */
function MoveToAccount({ isReady }: { isReady: boolean }) {
  const fetcher = useFetcher<typeof action>();
  const [isConfirming, setIsConfirming] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const isMoving = fetcher.state !== "idle";

  function cancel() {
    // flushSync shows the button again right away, so it can take focus.
    flushSync(() => setIsConfirming(false));
    buttonRef.current?.focus();
  }

  if (isConfirming) {
    return (
      <Confirm
        layout="row"
        message="Move to your account?"
        detail="It will be saved there instead of in this browser."
        rowButtonClassName={BUTTON_CLASS}
        onYes={() => {
          setIsConfirming(false);
          void fetcher.submit(
            { intent: "move-to-account" },
            { method: "post" },
          );
        }}
        onNo={cancel}
      />
    );
  }
  return (
    <>
      {fetcher.data?.error && (
        <p role="alert" className="self-center text-danger">
          Couldn't move it: {fetcher.data.error}
        </p>
      )}
      <button
        ref={buttonRef}
        type="button"
        disabled={!isReady || isMoving}
        onClick={() => setIsConfirming(true)}
        className={cn(BUTTON_CLASS, "disabled:opacity-50")}
      >
        {isMoving ? "Moving…" : "Move to account"}
      </button>
    </>
  );
}

/**
 * Your own tab, in the trash. It can be read, but not changed until it's
 * restored. (Anyone else gets "Tab not found".)
 */
function TrashedTab({ tab, score }: TabProps) {
  const navigation = useNavigation();
  return (
    <TabLayout
      editor={<TabEditor score={score} readOnly />}
      status={
        <p>
          This tab is in the trash.{" "}
          <span className="text-muted">
            {/* Never null here; the check is for TypeScript. */}
            {tab.deletedAt && deletionText(tab.deletedAt)}.
          </span>
        </p>
      }
      actions={
        <Form method="post">
          <input type="hidden" name="intent" value="restore" />
          <input type="hidden" name="storage" value={tab.storage} />
          <button
            type="submit"
            disabled={navigation.state !== "idle"}
            className={BUTTON_CLASS}
          >
            Restore
          </button>
        </Form>
      }
    />
  );
}

/** The editor, with a row of status and buttons below it. */
function TabLayout({
  editor,
  status,
  actions,
}: {
  editor: ReactNode;
  status: ReactNode;
  actions?: ReactNode;
}) {
  return (
    // As tall as the window minus the header, so the editor fits on screen
    // and its notation scrolls inside it. No padding: TabUI has its own.
    <div className="flex h-[calc(100dvh-var(--spacing-header))] flex-col pb-3">
      {/* `min-h-0` lets the editor shrink to the space that's left. */}
      <div className="min-h-0 flex-1">{editor}</div>
      {/* `px-4` lines this row up with TabUI's panels, which have padding. */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 text-sm">
        <div className="flex items-center gap-2">{status}</div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </div>
  );
}

/**
 * Shown instead of the page when the loader or the page throws. React Router
 * passes the error through useRouteError.
 */
export function ErrorBoundary() {
  const error = useRouteError();
  const isNotFound = isRouteErrorResponse(error) && error.status === 404;

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-2 p-6">
      <h1 className="text-2xl font-bold">
        {isNotFound ? "Tab not found" : "Couldn't open this tab"}
      </h1>
      {!isNotFound && (
        <p className="text-muted">This tab's data couldn't be read.</p>
      )}
      <Link to="/me" className="text-accent hover:underline">
        Back to my tabs
      </Link>
    </div>
  );
}
