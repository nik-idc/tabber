// The only tab data module that pages import. Tabs live in one of two places
// (`TabStorage`): in this browser (`local/`) or in the logged-in user's
// account (`cloud/`). This file sends each call to the right one.
//
// Saves keep one promise everywhere: they're applied in the order they're
// made (see `local/tabs.ts` and `createScoreSaver` in `cloud/tabs.ts`).

import type { SerializedScoreV1 } from "@atikincode/tabui";
import { DEFAULT_TAB_TITLE } from "@tabber/shared/tabs";
import { ACCOUNTS_ENABLED } from "../config";
import { ApiError } from "./api";
import * as cloud from "./cloud/tabs";
import * as local from "./local/tabs";
import { filterBySearch } from "./tabLists";
import type {
  OpenedTab,
  TabChanges,
  TabSort,
  TabStorage,
  TabSummary,
  TrashSort,
  TrashedTab,
  Visibility,
} from "./types";

export { DEFAULT_TAB_TITLE };
export { TAB_SORTS, TRASH_SORTS } from "./types";
export type {
  OpenedTab,
  TabChanges,
  TabSort,
  TabStorage,
  TabSummary,
  TrashSort,
  TrashedTab,
  Visibility,
} from "./types";

/** Tabs from this browser and from the account. */
export interface TabLists<T> {
  local: T[];
  /** The account's tabs, or null when nobody is logged in. */
  cloud: T[] | null;
  /** Set when the account's tabs couldn't be loaded. Local ones still work. */
  cloudError?: string;
}

/**
 * Loads a list from this browser and one from the account, at the same time.
 * If the account's list fails, the local one still shows.
 */
async function bothLists<T>(
  loadLocal: () => Promise<T[]>,
  loadCloud: () => Promise<T[] | null>,
): Promise<TabLists<T>> {
  const [localTabs, cloudResult] = await Promise.all([
    loadLocal(),
    loadCloudList(loadCloud),
  ]);
  return { local: localTabs, ...cloudResult };
}

async function loadCloudList<T>(
  load: () => Promise<T[] | null>,
): Promise<Pick<TabLists<T>, "cloud" | "cloudError">> {
  if (!ACCOUNTS_ENABLED) return { cloud: null };
  try {
    return { cloud: await load() };
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    console.error("Loading the account's tabs failed:", error);
    return { cloud: null, cloudError: error.message };
  }
}

/**
 * The tabs in this browser and in the account, if logged in, sorted. Tabs in
 * the trash are left out.
 */
export function listTabs(
  sort: TabSort = "custom",
): Promise<TabLists<TabSummary>> {
  return bothLists(
    () => local.listTabs(sort),
    () => cloud.listTabs(sort),
  );
}

/** The tabs in the trash, in this browser and in the account, if logged in. */
export function listTrash(
  sort: TrashSort = "deleted",
): Promise<TabLists<TrashedTab>> {
  return bothLists(
    () => local.listTrash(sort),
    () => cloud.listTrash(sort),
  );
}

/**
 * Returns the tabs whose title or artist contains every word of `query`,
 * from this browser and the account. Best matches first; see
 * `filterBySearch`. Reads every tab, which is fine for one person's tabs.
 * Searching everyone's tabs (Phase 2) happens in the database instead.
 */
export async function searchTabs(query: string): Promise<TabSummary[]> {
  const { local: localTabs, cloud: cloudTabs } = await listTabs("title");
  return filterBySearch([...(cloudTabs ?? []), ...localTabs], query);
}

/**
 * Opens a tab: one in this browser, or one on the server that's yours or
 * shared with a link. Undefined if there's no such tab you can open. Your
 * own tabs open even from the trash, with `deletedAt` set.
 */
export async function openTab(id: string): Promise<OpenedTab | undefined> {
  // Local first: it's quick, and works without the server. Ids are random,
  // so a local and a cloud tab never share one.
  const tab = await local.openTab(id);
  if (tab) return tab;
  return ACCOUNTS_ENABLED ? cloud.getTab(id) : undefined;
}

/**
 * Creates a tab and returns it. Without a score, the tab starts empty. With
 * one, for example from an imported file, the tab gets that score and its
 * title and artist.
 */
export async function createTab(
  storage: TabStorage,
  score?: SerializedScoreV1,
): Promise<TabSummary> {
  if (score === undefined) {
    // Loaded only when needed, so TabUI isn't part of every page's download.
    const { Score, serializeScore } = await import("@atikincode/tabui");
    score = serializeScore(new Score([], DEFAULT_TAB_TITLE, ""));
  }
  return storage === "cloud" ? cloud.createTab(score) : local.createTab(score);
}

/**
 * Changes a tab's title and/or artist, in both the summary and the score. An
 * empty title becomes the default title.
 */
export function updateTab(
  storage: TabStorage,
  id: string,
  changes: TabChanges,
): Promise<void> {
  return storage === "cloud"
    ? cloud.updateTab(id, changes)
    : local.updateTab(id, changes);
}

/**
 * Moves a tab from this browser into the account. It keeps its id, so links
 * to it still work, and its dates. The browser's copy is deleted only after
 * the account has the tab: if the upload fails, the tab stays here.
 */
export async function moveToAccount(id: string): Promise<void> {
  const found = await local.getTabAndScore(id);
  if (!found) throw new Error(`Tab ${id} doesn't exist.`);
  const { tab, score } = found;
  await cloud.createTab(score, {
    id,
    createdAt: tab.createdAt,
    updatedAt: tab.updatedAt,
  });
  // Not to the trash: the tab isn't deleted, it's in the account now.
  await local.deleteForever(id);
}

/**
 * Moves every tab in this browser into the account, except the ones in the
 * trash. They keep their order, above the account's other tabs. Stops at
 * the first tab that fails; the ones before it stay moved.
 * `onProgress(done, total)` is called before each tab.
 */
export async function moveAllToAccount(
  onProgress: (done: number, total: number) => void,
): Promise<void> {
  const tabs = await local.listTabs("custom");
  // Each new account tab goes first, so the last one is moved first.
  const reversed = tabs.toReversed();
  for (const [done, tab] of reversed.entries()) {
    onProgress(done, tabs.length);
    await moveToAccount(tab.id);
  }
}

/** Who can open an account tab. Local tabs can't be shared. */
export function setVisibility(id: string, visibility: Visibility) {
  return cloud.updateTab(id, { visibility });
}

/**
 * Moves a tab to `toIndex` in the custom order of its own list (this
 * browser's or the account's), where 0 is first.
 */
export function moveTab(
  storage: TabStorage,
  id: string,
  toIndex: number,
): Promise<void> {
  return storage === "cloud"
    ? cloud.moveTab(id, toIndex)
    : local.moveTab(id, toIndex);
}

/** Moves a tab to the trash. */
export function trashTab(storage: TabStorage, id: string): Promise<void> {
  return storage === "cloud" ? cloud.trashTab(id) : local.trashTab(id);
}

/** Takes a tab out of the trash, back to its old place in the list. */
export function restoreTab(storage: TabStorage, id: string): Promise<void> {
  return storage === "cloud" ? cloud.restoreTab(id) : local.restoreTab(id);
}

/** Takes every tab in one trash (this browser's or the account's) out. */
export function restoreAll(storage: TabStorage): Promise<void> {
  return storage === "cloud" ? cloud.restoreAll() : local.restoreAll();
}

/** Deletes a tab in the trash, and its score, for good. */
export function deleteForever(storage: TabStorage, id: string): Promise<void> {
  return storage === "cloud"
    ? cloud.deleteForever(id)
    : local.deleteForever(id);
}

/** Deletes every tab in one trash (this browser's or the account's). */
export function emptyTrash(storage: TabStorage): Promise<void> {
  return storage === "cloud" ? cloud.emptyTrash() : local.emptyTrash();
}

/**
 * Returns the function that saves an opened tab's score. You don't have to
 * wait for a save to finish: saves are applied in the order they're made.
 * For account tabs, a save fails with ApiError 409 if the tab was changed
 * somewhere else since it was opened.
 */
export function scoreSaver(
  tab: OpenedTab,
): (score: SerializedScoreV1) => Promise<void> {
  if (tab.storage === "cloud") {
    return cloud.createScoreSaver(tab.id, tab.revision);
  }
  return (score) => local.saveScore(tab.id, score);
}
