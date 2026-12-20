// Tab facts that the API and the web app must agree on: names, limits, and
// the shapes of the API's answers. No zod here, so the web app's main
// download doesn't need it (the API's own schemas use these).

/** Shown when a tab's title is empty. */
export const DEFAULT_TAB_TITLE = "Untitled tab";

/** The longest title or artist the API accepts when they're edited directly. */
export const MAX_TAB_TEXT_LENGTH = 200;

/**
 * Who can open a tab.
 * - private: only its owner.
 * - unlisted: anyone with the link.
 * - public: anyone with the link too, and listed on the owner's profile.
 *   Later also in search.
 */
export const VISIBILITIES = ["private", "unlisted", "public"] as const;
export type Visibility = (typeof VISIBILITIES)[number];

/**
 * The longest request body the tab routes accept, after unzipping. A score
 * with 1000 dense bars is about 7.5 MB.
 */
export const MAX_SCORE_BYTES = 20 * 1024 * 1024;

/** A tab in a list. The API leaves out the score, which can be large. */
export interface CloudTabSummary {
  id: string;
  title: string;
  artist: string;
  visibility: Visibility;
  /** Order on the owner's My tabs page: lower comes first. */
  position: number;
  /**
   * Goes up by one each time the score changes. A save names the revision it
   * started from, so the API can refuse it if another device saved first.
   */
  revision: number;
  /** ISO date and time. */
  createdAt: string;
  /** ISO date and time. */
  updatedAt: string;
}

/** One opened tab, with its score. */
export interface CloudTab extends CloudTabSummary {
  /** A TabUI score (`SerializedScoreV1`), already checked by the API. */
  score: unknown;
  /** Whether the logged-in user owns the tab and may change it. */
  isOwner: boolean;
  ownerUsername: string;
  /** The owner's profile picture, or null. */
  ownerAvatarUrl: string | null;
  /**
   * When the tab was moved to the trash (ISO date and time), or null. Only
   * its owner can open a tab in the trash; for anyone else it's gone.
   */
  deletedAt: string | null;
}

/**
 * How many days a deleted tab stays in the trash. After that, it's deleted
 * forever.
 */
export const TRASH_DAYS = 30;

/** A tab in the trash. */
export interface TrashedCloudTab extends CloudTabSummary {
  /** When it was moved to the trash. ISO date and time. */
  deletedAt: string;
}

/** The answer to a score save. */
export interface SavedScore {
  revision: number;
  /** ISO date and time. */
  updatedAt: string;
}
