import { MAX_TAB_TEXT_LENGTH, VISIBILITIES } from "@tabber/shared/tabs";
import { z } from "zod";

// The score is checked by TabUI (ScoreCheckerService), not here.

export const createTabSchema = z.object({
  score: z.unknown(),
  // Only for tabs moved from the browser into the account: they keep their
  // id, so links to them still work, and their dates. Dates in the future
  // become now (see TabsService.create).
  id: z.uuid().optional(),
  createdAt: z.iso.datetime().optional(),
  updatedAt: z.iso.datetime().optional(),
});
export type CreateTabInput = z.output<typeof createTabSchema>;

export const saveScoreSchema = z.object({
  score: z.unknown(),
  /** The revision the edits started from. */
  revision: z.int().min(0),
});
export type SaveScoreInput = z.output<typeof saveScoreSchema>;

// Omitted fields stay as they are.
export const updateTabSchema = z.object({
  title: z.string().max(MAX_TAB_TEXT_LENGTH).optional(),
  artist: z.string().max(MAX_TAB_TEXT_LENGTH).optional(),
  visibility: z.enum(VISIBILITIES).optional(),
});
export type UpdateTabInput = z.output<typeof updateTabSchema>;

export const moveTabSchema = z.object({
  /** The tab's new place in the owner's custom order; 0 is first. */
  toIndex: z.int().min(0),
});
export type MoveTabInput = z.output<typeof moveTabSchema>;
