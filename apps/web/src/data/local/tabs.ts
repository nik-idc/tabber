// Tabs stored in the browser, in IndexedDB. Pages use these through
// `data/tabs.ts`, never directly.

import type { SerializedScoreV1 } from "@atikincode/tabui";
import { normalizeText, getQueryWords } from "../../utils/searchText";
import type { TabChanges, TabSort, TabSummary } from "../types";
import {
  SCORES_STORE,
  TABS_STORE,
  openDb,
  requestToPromise,
  transactionDone,
} from "./db";

export const DEFAULT_TAB_TITLE = "Untitled tab";

/** How each sort orders two tabs. Negative means `a` comes first. */
const compareBy: Record<TabSort, (a: TabSummary, b: TabSummary) => number> = {
  custom: (a, b) => a.position - b.position,
  edited: (a, b) => b.updatedAt.localeCompare(a.updatedAt),
  title: (a, b) => a.title.localeCompare(b.title),
  // Tabs without an artist go last. Same artist: by title.
  artist: (a, b) =>
    Number(a.artist === "") - Number(b.artist === "") ||
    a.artist.localeCompare(b.artist) ||
    a.title.localeCompare(b.title),
};

/** Returns a tab's score, or undefined if the tab doesn't exist. */
export async function getScore(
  id: string,
): Promise<SerializedScoreV1 | undefined> {
  const db = await openDb();
  const store = db.transaction(SCORES_STORE).objectStore(SCORES_STORE);
  return requestToPromise<SerializedScoreV1 | undefined>(store.get(id));
}

/** Returns all tabs, sorted. */
export async function listTabs(
  sort: TabSort = "custom",
): Promise<TabSummary[]> {
  const db = await openDb();
  const store = db.transaction(TABS_STORE).objectStore(TABS_STORE);
  const tabs = await requestToPromise<TabSummary[]>(store.getAll());
  return tabs.sort(compareBy[sort]);
}

/**
 * Returns the tabs whose title or artist contains every word of `query`.
 * Case and accents don't matter: "beyonce halo" finds "Halo" by "Beyoncé".
 * An empty query finds nothing.
 *
 * Best matches come first (see `searchRank`), then by title.
 *
 * Reads every tab, which is fine for one person's tabs. The server version
 * (Phase 2) searches in the database instead.
 */
export async function searchTabs(query: string): Promise<TabSummary[]> {
  const words = getQueryWords(query);
  if (words.length === 0) {
    return [];
  }
  const tabs = await listTabs("title");
  const ranked = tabs
    .map((tab) => ({ tab, rank: searchRank(tab, words) }))
    .filter((result) => result.rank !== undefined);
  // `sort` is stable, so tabs with the same rank stay sorted by title.
  ranked.sort((a, b) => (a.rank ?? 0) - (b.rank ?? 0));
  return ranked.map((result) => result.tab);
}

/**
 * How well a tab matches the query's words. Lower is better; undefined
 * means no match.
 * - 0: the title starts with the query ("enter s" for "Enter Sandman").
 * - 1: every word starts a word of the title or artist ("sand" for
 *   "Enter Sandman").
 * - 2: every word is somewhere in the title or artist ("andma").
 */
function searchRank(tab: TabSummary, words: string[]) {
  const text = normalizeText(`${tab.title} ${tab.artist}`);
  if (!words.every((word) => text.includes(word))) {
    return undefined;
  }
  if (normalizeText(tab.title).startsWith(words.join(" "))) {
    return 0;
  }
  // Anything but letters and digits separates words, so "dc" starts a word
  // of "AC/DC".
  const textWords = text.split(/[^\p{L}\p{N}]+/u);
  if (words.every((word) => textWords.some((w) => w.startsWith(word)))) {
    return 1;
  }
  return 2;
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
 * Creates a tab and returns it. Without a score, the tab starts empty. With
 * one, for example from an imported file, the tab gets that score and its
 * title and artist.
 */
export async function createTab(
  score?: SerializedScoreV1,
): Promise<TabSummary> {
  if (score === undefined) {
    // Loaded only when needed, so TabUI isn't part of every page's download.
    const { Score, serializeScore } = await import("@atikincode/tabui");
    score = serializeScore(new Score([], DEFAULT_TAB_TITLE, ""));
  }
  const { title, artist } = titleAndArtist(score);

  const db = await openDb();
  const transaction = db.transaction([TABS_STORE, SCORES_STORE], "readwrite");
  const tabs = transaction.objectStore(TABS_STORE);

  // New tabs go first in the custom order: one below the lowest position.
  const existing = await requestToPromise<TabSummary[]>(tabs.getAll());
  const position =
    existing.length === 0
      ? 0
      : Math.min(...existing.map((other) => other.position)) - 1;

  const now = new Date().toISOString();
  const tab: TabSummary = {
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
  return tab;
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
    requestToPromise<TabSummary | undefined>(tabs.get(id)),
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

  const tab = await requestToPromise<TabSummary | undefined>(tabs.get(id));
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

  const all = await requestToPromise<TabSummary[]>(store.getAll());
  const tab = all.find((t) => t.id === id);
  if (!tab) {
    transaction.abort();
    throw new Error(`Tab ${id} doesn't exist.`);
  }
  // The other tabs, in order. The moved tab goes between
  // others[toIndex - 1] and others[toIndex].
  const others = all.filter((t) => t.id !== id).sort(compareBy.custom);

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

/** Deletes a tab and its score. */
export async function deleteTab(id: string): Promise<void> {
  const db = await openDb();
  const transaction = db.transaction([TABS_STORE, SCORES_STORE], "readwrite");
  transaction.objectStore(TABS_STORE).delete(id);
  transaction.objectStore(SCORES_STORE).delete(id);
  await transactionDone(transaction);
}
