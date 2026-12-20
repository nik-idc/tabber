// Tabs stored in the browser, in IndexedDB. Pages use these through
// `data/tabs.ts`, never directly.

import type { SerializedScoreV1 } from "@atikincode/tabui";
import { DEFAULT_TAB_TITLE } from "@tabber/shared/tabs";
import { deletedForeverAt } from "../../utils/trash";
import { compareBy, compareTrashBy } from "../tabLists";
import type {
  OpenedTab,
  TabChanges,
  TabSort,
  TabSummary,
  TrashSort,
  TrashedTab,
} from "../types";
import {
  SCORES_STORE,
  TABS_STORE,
  openDb,
  requestToPromise,
  transactionDone,
} from "./db";

/**
 * A tab as stored in IndexedDB. Everything here is local, so the stored
 * records don't say so; `withStorage` adds it when they're read.
 *
 * `deletedAt` is set while the tab is in the trash. IndexedDB records have
 * no fixed columns, so tabs saved before the trash existed simply don't have
 * it, and nothing needs to change in the database.
 */
type LocalTab = Omit<Extract<TabSummary, { storage: "local" }>, "storage"> & {
  deletedAt?: string;
};

function withStorage(tab: LocalTab): TabSummary {
  return { ...tab, storage: "local" };
}

/** Opens a tab with its score, or returns undefined if it doesn't exist. */
export async function openTab(id: string): Promise<OpenedTab | undefined> {
  const db = await openDb();
  const transaction = db.transaction([TABS_STORE, SCORES_STORE]);
  const [tab, score] = await Promise.all([
    requestToPromise<LocalTab | undefined>(
      transaction.objectStore(TABS_STORE).get(id),
    ),
    requestToPromise<SerializedScoreV1 | undefined>(
      transaction.objectStore(SCORES_STORE).get(id),
    ),
  ]);
  if (!tab || !score) return undefined;
  return {
    id,
    storage: "local",
    score,
    canEdit: true,
    deletedAt: tab.deletedAt ?? null,
  };
}

/**
 * A tab's summary and score, or undefined if it doesn't exist. For moving
 * the tab into the account.
 */
export async function getTabAndScore(
  id: string,
): Promise<{ tab: TabSummary; score: SerializedScoreV1 } | undefined> {
  const db = await openDb();
  const transaction = db.transaction([TABS_STORE, SCORES_STORE]);
  const [tab, score] = await Promise.all([
    requestToPromise<LocalTab | undefined>(
      transaction.objectStore(TABS_STORE).get(id),
    ),
    requestToPromise<SerializedScoreV1 | undefined>(
      transaction.objectStore(SCORES_STORE).get(id),
    ),
  ]);
  return tab && score ? { tab: withStorage(tab), score } : undefined;
}

/**
 * Reads every tab record, and deletes the ones whose time in the trash is
 * up. The browser has no server to do it on a timer, so it happens whenever
 * a list is read. Returns the tabs that are left.
 */
async function readAllTabs(): Promise<LocalTab[]> {
  const db = await openDb();
  const store = db.transaction(TABS_STORE).objectStore(TABS_STORE);
  const tabs = await requestToPromise<LocalTab[]>(store.getAll());
  const now = new Date();
  const expired = tabs.filter(
    (tab) => tab.deletedAt && deletedForeverAt(tab.deletedAt) <= now,
  );
  if (expired.length === 0) return tabs;
  await deleteRecords(expired.map((tab) => tab.id));
  return tabs.filter((tab) => !expired.includes(tab));
}

/** Returns the tabs that aren't in the trash, sorted. */
export async function listTabs(
  sort: TabSort = "custom",
): Promise<TabSummary[]> {
  const tabs = await readAllTabs();
  return tabs
    .filter((tab) => !tab.deletedAt)
    .sort(compareBy[sort])
    .map(withStorage);
}

/** Returns the tabs in the trash, sorted. */
export async function listTrash(
  sort: TrashSort = "deleted",
): Promise<TrashedTab[]> {
  const tabs = await readAllTabs();
  const trashed: TrashedTab[] = [];
  for (const tab of tabs) {
    if (tab.deletedAt)
      trashed.push({ ...withStorage(tab), deletedAt: tab.deletedAt });
  }
  return trashed.sort(compareTrashBy[sort]);
}

/**
 * Returns the title and artist to show for a score. They're edited in TabUI,
 * so the score is where they come from. An empty title becomes the default
 * title.
 */
function titleAndArtist(score: SerializedScoreV1) {
  return {
    title: score.name.trim() || DEFAULT_TAB_TITLE,
    artist: score.artist.trim(),
  };
}

/**
 * Creates a tab with this score, and returns it. The tab gets the score's
 * title and artist.
 */
export async function createTab(score: SerializedScoreV1): Promise<TabSummary> {
  const { title, artist } = titleAndArtist(score);

  const db = await openDb();
  const transaction = db.transaction([TABS_STORE, SCORES_STORE], "readwrite");
  const tabs = transaction.objectStore(TABS_STORE);

  // New tabs go first in the custom order: one below the lowest position.
  // Tabs in the trash count too, so one restored later doesn't share its
  // old position with this one.
  const existing = await requestToPromise<LocalTab[]>(tabs.getAll());
  const position =
    existing.length === 0
      ? 0
      : Math.min(...existing.map((other) => other.position)) - 1;

  const now = new Date().toISOString();
  const tab: LocalTab = {
    id: crypto.randomUUID(),
    title,
    artist,
    position,
    createdAt: now,
    updatedAt: now,
  };

  tabs.add(tab);
  transaction
    .objectStore(SCORES_STORE)
    .add({ ...score, name: title, artist }, tab.id);
  await transactionDone(transaction);
  return withStorage(tab);
}

/**
 * Changes a tab's title and/or artist, in both the summary and the score. An
 * empty title becomes the default title.
 */
export async function updateTab(
  id: string,
  changes: TabChanges,
): Promise<void> {
  const db = await openDb();
  const transaction = db.transaction([TABS_STORE, SCORES_STORE], "readwrite");
  const tabs = transaction.objectStore(TABS_STORE);
  const scores = transaction.objectStore(SCORES_STORE);

  const [tab, score] = await Promise.all([
    requestToPromise<LocalTab | undefined>(tabs.get(id)),
    requestToPromise<SerializedScoreV1 | undefined>(scores.get(id)),
  ]);
  if (!tab || !score) {
    transaction.abort();
    throw new Error(`Tab ${id} doesn't exist.`);
  }

  let { title, artist } = tab;
  if (changes.title !== undefined) {
    title = changes.title.trim() || DEFAULT_TAB_TITLE;
  }
  if (changes.artist !== undefined) {
    artist = changes.artist.trim();
  }

  tabs.put({ ...tab, title, artist, updatedAt: new Date().toISOString() });
  scores.put({ ...score, name: title, artist }, id);
  await transactionDone(transaction);
}

/**
 * Saves a tab's score, and copies its title and artist into the tab's
 * summary. An empty title becomes the default title.
 *
 * You don't have to wait for a save to finish. Saves happen in the order
 * you call them, and a later read always sees them. (IndexedDB does this.)
 */
export async function saveScore(
  id: string,
  score: SerializedScoreV1,
): Promise<void> {
  const db = await openDb();
  const transaction = db.transaction([TABS_STORE, SCORES_STORE], "readwrite");
  const tabs = transaction.objectStore(TABS_STORE);

  const tab = await requestToPromise<LocalTab | undefined>(tabs.get(id));
  if (!tab) {
    transaction.abort();
    throw new Error(`Tab ${id} doesn't exist.`);
  }

  const { title, artist } = titleAndArtist(score);
  tabs.put({ ...tab, title, artist, updatedAt: new Date().toISOString() });
  transaction
    .objectStore(SCORES_STORE)
    .put({ ...score, name: title, artist }, id);
  await transactionDone(transaction);
}

/**
 * Moves a tab to `toIndex` in the custom order, where 0 is first.
 *
 * Only the moved tab is written: it gets a position halfway between its new
 * neighbors. For example, moving a tab between positions 1 and 2 gives it 1.5.
 */
export async function moveTab(id: string, toIndex: number): Promise<void> {
  const db = await openDb();
  const transaction = db.transaction(TABS_STORE, "readwrite");
  const store = transaction.objectStore(TABS_STORE);

  const all = await requestToPromise<LocalTab[]>(store.getAll());
  const tab = all.find((t) => t.id === id);
  if (!tab) {
    transaction.abort();
    throw new Error(`Tab ${id} doesn't exist.`);
  }
  // The other tabs, in order. The moved tab goes between
  // others[toIndex - 1] and others[toIndex]. Tabs in the trash aren't in
  // the list, so they don't count.
  const others = all
    .filter((t) => t.id !== id && !t.deletedAt)
    .sort(compareBy.custom);

  let position = positionBetween(
    others[toIndex - 1]?.position,
    others[toIndex]?.position,
  );
  if (position === undefined) {
    // After many moves into the same gap, the numbers get too close together
    // to have one in between. Renumber everything (0, 1, 2, ...), which is
    // rare, and try again.
    others.forEach((other, index) => {
      other.position = index;
      store.put(other);
    });
    position = toIndex - 0.5;
  }

  store.put({ ...tab, position });
  await transactionDone(transaction);
}

/**
 * A number between `before` and `after`. Either one is missing at the start
 * or end of the list. Returns undefined if there's no number between them.
 */
function positionBetween(
  before: number | undefined,
  after: number | undefined,
): number | undefined {
  if (after === undefined) {
    return before === undefined ? 0 : before + 1;
  }
  if (before === undefined) {
    return after - 1;
  }

  const middle = (before + after) / 2;
  return middle > before && middle < after ? middle : undefined;
}

/** Sets or clears a tab's `deletedAt`. */
async function setDeletedAt(id: string, deletedAt: string | undefined) {
  const db = await openDb();
  const transaction = db.transaction(TABS_STORE, "readwrite");
  const store = transaction.objectStore(TABS_STORE);
  const tab = await requestToPromise<LocalTab | undefined>(store.get(id));
  if (!tab) {
    transaction.abort();
    throw new Error(`Tab ${id} doesn't exist.`);
  }
  store.put({ ...tab, deletedAt });
  await transactionDone(transaction);
}

/** Moves a tab to the trash. */
export function trashTab(id: string): Promise<void> {
  return setDeletedAt(id, new Date().toISOString());
}

/**
 * Takes a tab out of the trash. Its position was kept, so it goes back to
 * its old place in the custom order.
 */
export function restoreTab(id: string): Promise<void> {
  return setDeletedAt(id, undefined);
}

/** Takes every tab out of the trash, each back to its old place. */
export async function restoreAll(): Promise<void> {
  const db = await openDb();
  const transaction = db.transaction(TABS_STORE, "readwrite");
  const store = transaction.objectStore(TABS_STORE);
  const tabs = await requestToPromise<LocalTab[]>(store.getAll());
  for (const tab of tabs) {
    if (tab.deletedAt) store.put({ ...tab, deletedAt: undefined });
  }
  await transactionDone(transaction);
}

/** Deletes tabs and their scores for good. */
async function deleteRecords(ids: string[]): Promise<void> {
  const db = await openDb();
  const transaction = db.transaction([TABS_STORE, SCORES_STORE], "readwrite");
  for (const id of ids) {
    transaction.objectStore(TABS_STORE).delete(id);
    transaction.objectStore(SCORES_STORE).delete(id);
  }
  await transactionDone(transaction);
}

/** Deletes a tab in the trash for good. */
export function deleteForever(id: string): Promise<void> {
  return deleteRecords([id]);
}

/** Deletes every tab in the trash for good. */
export async function emptyTrash(): Promise<void> {
  const trashed = await listTrash();
  await deleteRecords(trashed.map((tab) => tab.id));
}
