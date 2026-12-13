// Loaded only when a tab is opened (see `lazy` in router.tsx), so TabUI isn't
// part of the download for other pages.
//
// The exports use React Router's fixed names (`loader`, `Component`, and so
// on), so the router can use this file as the route itself, without listing
// each part.

import { deserializeScore } from "@atikincode/tabui";
import {
  Link,
  data,
  isRouteErrorResponse,
  useLoaderData,
  useRouteError,
  type LoaderFunctionArgs,
  type ShouldRevalidateFunctionArgs,
} from "react-router";
import { TabEditor } from "../components/TabEditor";
import { getScore } from "../data/tabs";
import { useAutosave, type SaveStatus } from "../hooks/useAutosave";
import { downloadTabFile } from "../files/tabFiles";

const SAVE_STATUS_TEXT: Record<SaveStatus, string> = {
  saved: "Saved",
  saving: "Saving…",
  error: "Couldn't save",
};

const EXPORT_BUTTON_CLASS =
  "rounded-md border border-border px-2 py-1 transition-colors hover:bg-surface";

/** Runs before the page shows. The page reads the result with useLoaderData. */
export async function loader({ params }: LoaderFunctionArgs) {
  const tabId = params["tabId"] ?? "";
  const score = await getScore(tabId);
  if (score === undefined) {
    // Shown by ErrorBoundary below.
    throw data(null, { status: 404 });
  }
  return { tabId, score: deserializeScore(score) };
}

/**
 * Decides whether the loader runs again. By default it reruns after any
 * action, which would give TabEditor a new score and restart the editor,
 * losing undo history and the selection. Only reload for a different tab.
 */
export function shouldRevalidate({
  currentParams,
  nextParams,
}: ShouldRevalidateFunctionArgs) {
  return currentParams["tabId"] !== nextParams["tabId"];
}

export function Component() {
  const { tabId, score } = useLoaderData<typeof loader>();
  const { status, onEdit } = useAutosave(tabId, score);

  return (
    // As tall as the window minus the header, so the editor fits on screen
    // and its notation scrolls inside it. No padding: TabUI has its own.
    <div className="flex h-[calc(100dvh-var(--spacing-header))] flex-col pb-3">
      {/* `min-h-0` lets the editor shrink to the space that's left. */}
      <div className="min-h-0 flex-1">
        <TabEditor score={score} onEdit={onEdit} />
      </div>
      {/* `px-4` lines this row up with TabUI's panels, which have padding. */}
      <div className="flex items-center justify-between gap-4 px-4 text-sm">
        {/* `role="status"` makes screen readers announce changes. */}
        <p
          role="status"
          className={status === "error" ? "text-danger" : "text-muted"}
        >
          {SAVE_STATUS_TEXT[status]}
        </p>
        {/* Exports the score as it is in the editor, saved or not. */}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void downloadTabFile(score, "tabui")}
            className={EXPORT_BUTTON_CLASS}
          >
            Export TabUI file
          </button>
          <button
            type="button"
            onClick={() => void downloadTabFile(score, "musicxml")}
            className={EXPORT_BUTTON_CLASS}
          >
            Export MusicXML
          </button>
        </div>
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
