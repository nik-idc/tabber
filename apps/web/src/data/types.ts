// Data shapes shared by every data source: the browser (`local/`) and the
// server (`cloud/`).
import type { SerializedScoreV1 } from "@atikincode/tabui";
import type { Visibility } from "@tabber/shared/tabs";

export type { Visibility };

/**
 * Where a tab is stored: in this browser only, or on the server, in the
 * logged-in user's account.
 */
export type TabStorage = "local" | "cloud";

type TabSummaryFields = {
  id: string;
  title: string;
  artist: string;
  /**
   * Where the tab goes in your custom order: lower comes first. Only the order
   * matters, not the numbers themselves, so a moved tab can take any number
   * between its new neighbors'. See `moveTab`.
   */
  position: number;
  /** ISO date and time. */
  createdAt: string;
  /** ISO date and time. */
  updatedAt: string;
};

/**
 * What lists and cards need to know about a tab. The score itself is stored
 * separately, so listing tabs doesn't load every score. Only cloud tabs have
 * a visibility: local ones can't be shared.
 */
export type TabSummary = TabSummaryFields &
  ({ storage: "local" } | { storage: "cloud"; visibility: Visibility });

/** A tab in the trash. */
export type TrashedTab = TabSummary & {
  /** When it was moved to the trash. ISO date and time. */
  deletedAt: string;
};

/** A tab opened in the editor. */
export type OpenedTab = {
  id: string;
  score: SerializedScoreV1;
  /** False for other people's tabs, which open read-only. */
  canEdit: boolean;
  /**
   * When the tab was moved to the trash (ISO date and time), or null. Only
   * its owner can open a tab in the trash.
   */
  deletedAt: string | null;
} & (
  | { storage: "local" }
  | {
      storage: "cloud";
      visibility: Visibility;
      /** The revision this score is. Saves continue from it. */
      revision: number;
      ownerUsername: string;
      ownerAvatarUrl: string | null;
    }
);

/** The fields of a tab that can be edited directly. Omitted fields stay. */
export type TabChanges = Partial<Pick<TabSummaryFields, "title" | "artist">>;

/** The ways a tab list can be sorted. */
export const TAB_SORTS = ["custom", "edited", "title", "artist"] as const;
export type TabSort = (typeof TAB_SORTS)[number];

/**
 * The ways the trash can be sorted: by when the tabs were deleted (newest
 * first), or by title. Tabs in the trash have no custom order.
 */
export const TRASH_SORTS = ["deleted", "title"] as const;
export type TrashSort = (typeof TRASH_SORTS)[number];
