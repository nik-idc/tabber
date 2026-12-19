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
  Visibility,
} from "./types";

export { DEFAULT_TAB_TITLE };
export { TAB_SORTS } from "./types";
export type {
  OpenedTab,
  TabChanges,
  TabSort,
  TabStorage,
  TabSummary,
  Visibility,
} from "./types";

/** Everything on the My tabs page. */
export interface MyTabs {
  local: TabSummary[];
  /** The account's tabs, or null when nobody is logged in. */
  cloud: TabSummary[] | null;
  /** Set when the account's tabs couldn't be loaded. Local ones still work. */
  cloudError?: string;
}

/** The tabs in this browser and in the account, if logged in, sorted. */
export async function listTabs(sort: TabSort = "custom"): Promise<MyTabs> {
  const [localTabs, cloudResult] = await Promise.all([
    local.listTabs(sort),
    listCloudTabs(sort),
  ]);
  return { local: localTabs, ...cloudResult };
}

async function listCloudTabs(
  sort: TabSort,
): Promise<Pick<MyTabs, "cloud" | "cloudError">> {
  if (!ACCOUNTS_ENABLED) return { cloud: null };
  try {
    return { cloud: await cloud.listTabs(sort) };
  } catch (error) {
    if (!(error instanceof ApiError)) throw error;
    console.error("Loading the account's tabs failed:", error);
    return { cloud: null, cloudError: error.message };
  }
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
 * shared with a link. Undefined if there's no such tab you can open.
 */
export async function openTab(id: string): Promise<OpenedTab | undefined> {
  // Local first: it's quick, and works without the server. Ids are random,
  // so a local and a cloud tab never share one.
  const score = await local.getScore(id);
  if (score) return { id, storage: "local", score, canEdit: true };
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

/** Deletes a tab and its score. */
export function deleteTab(storage: TabStorage, id: string): Promise<void> {
  return storage === "cloud" ? cloud.deleteTab(id) : local.deleteTab(id);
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
