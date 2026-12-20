// Tabs stored on the server, in the logged-in user's account. Pages use these
// through `data/tabs.ts`, never directly.

import type { SerializedScoreV1 } from "@atikincode/tabui";
import type {
  CloudTab,
  CloudTabSummary,
  SavedScore,
  TrashedCloudTab,
} from "@tabber/shared/tabs";
import { ApiError, apiRequest } from "../api";
import { compareBy, compareTrashBy } from "../tabLists";
import type {
  OpenedTab,
  TabChanges,
  TabSort,
  TabSummary,
  TrashSort,
  TrashedTab,
  Visibility,
} from "../types";

function toSummary(tab: CloudTabSummary): TabSummary {
  return { ...tab, storage: "cloud" };
}

/** GETs a list that needs a login. Null when nobody is logged in. */
async function getList<T>(path: string): Promise<T[] | null> {
  let response;
  try {
    response = await apiRequest("GET", path);
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
  return (await response.json()) as T[];
}

/**
 * The logged-in user's tabs, sorted, without the ones in the trash. Null
 * when nobody is logged in.
 */
export async function listTabs(sort: TabSort): Promise<TabSummary[] | null> {
  const tabs = await getList<CloudTabSummary>("/tabs");
  return tabs && tabs.map(toSummary).sort(compareBy[sort]);
}

/**
 * The logged-in user's tabs in the trash, sorted. Null when nobody is
 * logged in.
 */
export async function listTrash(sort: TrashSort): Promise<TrashedTab[] | null> {
  const tabs = await getList<TrashedCloudTab>("/tabs/trash");
  return (
    tabs &&
    tabs
      .map((tab): TrashedTab => ({ ...tab, storage: "cloud" }))
      .sort(compareTrashBy[sort])
  );
}

/**
 * A tab with its score, or undefined if it doesn't exist or is someone
 * else's private tab (the API doesn't say which).
 */
export async function getTab(id: string): Promise<OpenedTab | undefined> {
  let response;
  try {
    response = await apiRequest("GET", `/tabs/${encodeURIComponent(id)}`);
  } catch (error) {
    // 400: not a valid id, so not a tab either.
    if (error instanceof ApiError && [400, 404].includes(error.status)) {
      return undefined;
    }
    throw error;
  }
  const tab = (await response.json()) as CloudTab;
  return {
    id: tab.id,
    storage: "cloud",
    score: tab.score as SerializedScoreV1,
    canEdit: tab.isOwner,
    visibility: tab.visibility,
    revision: tab.revision,
    ownerUsername: tab.ownerUsername,
    ownerAvatarUrl: tab.ownerAvatarUrl,
    deletedAt: tab.deletedAt,
  };
}

/**
 * Creates a tab with this score. It goes first in the custom order. A tab
 * moved from the browser passes `kept`: its id and dates.
 */
export async function createTab(
  score: SerializedScoreV1,
  kept?: { id: string; createdAt: string; updatedAt: string },
): Promise<TabSummary> {
  const response = await apiRequest("POST", "/tabs", {
    body: { score, ...kept },
    zip: true,
  });
  return toSummary((await response.json()) as CloudTabSummary);
}

/** Changes a tab's title, artist, or visibility. */
export async function updateTab(
  id: string,
  changes: TabChanges & { visibility?: Visibility },
): Promise<void> {
  await apiRequest("PATCH", `/tabs/${id}`, { body: changes });
}

export async function moveTab(id: string, toIndex: number): Promise<void> {
  await apiRequest("POST", `/tabs/${id}/move`, { body: { toIndex } });
}

/** Moves a tab to the trash. */
export async function trashTab(id: string): Promise<void> {
  await apiRequest("DELETE", `/tabs/${id}`);
}

/** Takes a tab out of the trash, back to its old place. */
export async function restoreTab(id: string): Promise<void> {
  await apiRequest("POST", `/tabs/${id}/restore`);
}

/** Takes every tab out of the trash, each back to its old place. */
export async function restoreAll(): Promise<void> {
  await apiRequest("POST", "/tabs/trash/restore");
}

/** Deletes a tab in the trash for good. */
export async function deleteForever(id: string): Promise<void> {
  await apiRequest("DELETE", `/tabs/${id}/forever`);
}

/** Deletes every tab in the trash for good. */
export async function emptyTrash(): Promise<void> {
  await apiRequest("DELETE", "/tabs/trash");
}

/**
 * Returns a function that saves the tab's score. Saves are sent one at a
 * time, in the order they're made, each from the revision the previous one
 * made. While one is on its way, only the newest waiting score is kept: the
 * ones before it would be overwritten right away anyway.
 *
 * If the API refuses a save because the tab changed elsewhere (409), every
 * later save fails the same way, without asking the API again.
 */
export function createScoreSaver(id: string, revision: number) {
  /** The save on its way, if any. */
  let current: Promise<void> | undefined;
  /** The score that waits for `current`, and everyone waiting on it. */
  let next:
    | {
        score: SerializedScoreV1;
        done: Promise<void>;
        resolve: () => void;
        reject: (error: unknown) => void;
      }
    | undefined;
  let conflict: ApiError | undefined;

  async function send(score: SerializedScoreV1) {
    if (conflict) throw conflict;
    try {
      const response = await apiRequest("PUT", `/tabs/${id}/score`, {
        body: { score, revision },
        zip: true,
      });
      revision = ((await response.json()) as SavedScore).revision;
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) conflict = error;
      throw error;
    }
  }

  /** Sends a score, then whatever came in meanwhile. */
  function start(score: SerializedScoreV1): Promise<void> {
    const sending = send(score);
    current = sending.finally(() => {
      current = undefined;
      const waiting = next;
      next = undefined;
      if (waiting) start(waiting.score).then(waiting.resolve, waiting.reject);
    });
    // `current` never rejects (it's only for waiting); this one can.
    current.catch(() => {});
    return sending;
  }

  return function save(score: SerializedScoreV1): Promise<void> {
    if (!current) return start(score);
    if (next) {
      // Replaces the waiting score; whoever waited for it now waits for this.
      next.score = score;
      return next.done;
    }
    let resolve!: () => void;
    let reject!: (error: unknown) => void;
    const done = new Promise<void>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    next = { score, done, resolve, reject };
    return done;
  };
}
