import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { SerializedScoreV1 } from "@atikincode/tabui";
import {
  DEFAULT_TAB_TITLE,
  type CloudTab,
  type CloudTabSummary,
  type SavedScore,
  type Visibility,
} from "@tabber/shared/tabs";
import {
  Visibility as DbVisibility,
  type Prisma,
} from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { ScoreCheckerService } from "./score-checker.service.js";
import type { SaveScoreInput, UpdateTabInput } from "./tabs.schemas.js";

/** The columns of a tab list: everything but the score. */
const SUMMARY_FIELDS = {
  id: true,
  title: true,
  artist: true,
  visibility: true,
  position: true,
  revision: true,
  createdAt: true,
  updatedAt: true,
} as const;

type SummaryRow = Prisma.TabGetPayload<{ select: typeof SUMMARY_FIELDS }>;

/** The database spells visibilities in capitals, the API in lowercase. */
const TO_DB_VISIBILITY: Record<Visibility, DbVisibility> = {
  private: DbVisibility.PRIVATE,
  unlisted: DbVisibility.UNLISTED,
  public: DbVisibility.PUBLIC,
};

function toSummary(row: SummaryRow): CloudTabSummary {
  return {
    ...row,
    visibility: row.visibility.toLowerCase() as Visibility,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function notFound() {
  return new NotFoundException("This tab doesn't exist.");
}

function conflict(revision: number) {
  return new ConflictException({
    message:
      "This tab was changed somewhere else. Reload to get the latest version.",
    revision,
  });
}

/**
 * The title and artist to show for a score. They're edited in TabUI, so the
 * score is where they come from. An empty title becomes the default title.
 * The score gets the cleaned-up values too, so both always match.
 */
function withTitleAndArtist(checked: unknown) {
  const score = checked as SerializedScoreV1;
  const title = score.name.trim() || DEFAULT_TAB_TITLE;
  const artist = score.artist.trim();
  return {
    title,
    artist,
    score: { ...score, name: title, artist } as Prisma.InputJsonObject,
  };
}

/**
 * A number between `before` and `after`. Either one is missing at the start
 * or end of the list. Returns undefined if there's no number between them.
 * The same rule as the browser's tabs (apps/web/src/data/local/tabs.ts).
 */
function positionBetween(
  before: number | undefined,
  after: number | undefined,
): number | undefined {
  if (after === undefined) return before === undefined ? 0 : before + 1;
  if (before === undefined) return after - 1;
  const middle = (before + after) / 2;
  return middle > before && middle < after ? middle : undefined;
}

/**
 * Tabs stored on the server. Only a tab's owner can change it. For anyone
 * else, the methods answer as if the tab didn't exist, so nobody can find
 * out which private tabs exist.
 */
@Injectable()
export class TabsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scores: ScoreCheckerService,
  ) {}

  /** The owner's tabs, in their custom order. */
  async list(ownerId: string): Promise<CloudTabSummary[]> {
    const rows = await this.prisma.tab.findMany({
      where: { ownerId },
      select: SUMMARY_FIELDS,
      orderBy: { position: "asc" },
    });
    return rows.map(toSummary);
  }

  /** Creates a tab from a score. It goes first in the custom order. */
  async create(ownerId: string, score: unknown): Promise<CloudTabSummary> {
    const checked = withTitleAndArtist(await this.scores.check(score));
    const first = await this.prisma.tab.findFirst({
      where: { ownerId },
      select: { position: true },
      orderBy: { position: "asc" },
    });
    const row = await this.prisma.tab.create({
      data: {
        ownerId,
        ...checked,
        position: first ? first.position - 1 : 0,
      },
      select: SUMMARY_FIELDS,
    });
    return toSummary(row);
  }

  /**
   * A tab with its score, for its owner, or for anyone if it isn't private.
   * `viewerId` is the logged-in user, if any.
   */
  async get(id: string, viewerId: string | undefined): Promise<CloudTab> {
    const row = await this.prisma.tab.findUnique({
      where: { id },
      select: {
        ...SUMMARY_FIELDS,
        score: true,
        ownerId: true,
        owner: { select: { username: true } },
      },
    });
    const isOwner = row !== null && row.ownerId === viewerId;
    if (!row || (row.visibility === DbVisibility.PRIVATE && !isOwner)) {
      throw notFound();
    }
    const { score, ownerId: _ownerId, owner, ...summary } = row;
    return {
      ...toSummary(summary),
      score,
      isOwner,
      ownerUsername: owner.username,
    };
  }

  /**
   * Changes the title, artist, or visibility. A new title or artist goes into
   * the score too, so it counts as a new revision.
   */
  async update(
    id: string,
    ownerId: string,
    changes: UpdateTabInput,
  ): Promise<CloudTabSummary> {
    const tab = await this.prisma.tab.findFirst({
      where: { id, ownerId },
      select: { title: true, artist: true, score: true, revision: true },
    });
    if (!tab) throw notFound();

    const data: Prisma.TabUpdateManyMutationInput = {};
    if (changes.visibility)
      data.visibility = TO_DB_VISIBILITY[changes.visibility];
    if (changes.title !== undefined || changes.artist !== undefined) {
      const title =
        changes.title === undefined
          ? tab.title
          : changes.title.trim() || DEFAULT_TAB_TITLE;
      const artist =
        changes.artist === undefined ? tab.artist : changes.artist.trim();
      data.title = title;
      data.artist = artist;
      data.score = { ...(tab.score as Prisma.JsonObject), name: title, artist };
      data.revision = { increment: 1 };
      data.updatedAt = new Date();
    }

    // Only if the score didn't change since it was read above. Otherwise a
    // save that came in between would be lost.
    const { count } = await this.prisma.tab.updateMany({
      where: { id, revision: tab.revision },
      data,
    });
    if (count === 0) throw conflict(tab.revision);
    const row = await this.prisma.tab.findUniqueOrThrow({
      where: { id },
      select: SUMMARY_FIELDS,
    });
    return toSummary(row);
  }

  /**
   * Saves a new score, and copies its title and artist into the tab. Refused
   * with 409 if the tab is no longer at `revision`: another device saved
   * first, and this save would overwrite its changes.
   */
  async saveScore(
    id: string,
    ownerId: string,
    { score, revision }: SaveScoreInput,
  ): Promise<SavedScore> {
    // Cheap checks first, before TabUI reads the whole score.
    const tab = await this.prisma.tab.findFirst({
      where: { id, ownerId },
      select: { revision: true },
    });
    if (!tab) throw notFound();
    if (tab.revision !== revision) throw conflict(tab.revision);

    const checked = withTitleAndArtist(await this.scores.check(score));
    const updatedAt = new Date();
    // The revision is checked again: another save may have finished while
    // TabUI was reading this one.
    const { count } = await this.prisma.tab.updateMany({
      where: { id, revision },
      data: { ...checked, revision: { increment: 1 }, updatedAt },
    });
    if (count === 0) {
      const current = await this.prisma.tab.findUnique({
        where: { id },
        select: { revision: true },
      });
      if (!current) throw notFound();
      throw conflict(current.revision);
    }
    return { revision: revision + 1, updatedAt: updatedAt.toISOString() };
  }

  /**
   * Moves a tab to `toIndex` in the owner's custom order, where 0 is first.
   * Only the moved tab changes: it gets a position halfway between its new
   * neighbors.
   */
  async move(id: string, ownerId: string, toIndex: number): Promise<void> {
    // A transaction, so the positions can't change between reading and
    // writing them.
    await this.prisma.$transaction(async (tx) => {
      const all = await tx.tab.findMany({
        where: { ownerId },
        select: { id: true, position: true },
        orderBy: { position: "asc" },
      });
      if (!all.some((tab) => tab.id === id)) throw notFound();
      // The other tabs, in order. The moved tab goes between
      // others[toIndex - 1] and others[toIndex].
      const others = all.filter((tab) => tab.id !== id);

      let position = positionBetween(
        others[toIndex - 1]?.position,
        others[toIndex]?.position,
      );
      if (position === undefined) {
        // After many moves into the same gap, the numbers get too close to
        // have one in between. Renumber everything (0, 1, 2, ...), which is
        // rare, and use the gap that makes.
        // One at a time: a transaction runs on one database connection.
        for (const [index, tab] of others.entries()) {
          await tx.tab.update({
            where: { id: tab.id },
            data: { position: index },
          });
        }
        position = toIndex - 0.5;
      }
      await tx.tab.update({ where: { id }, data: { position } });
    });
  }

  /** Deletes a tab for good. */
  async delete(id: string, ownerId: string): Promise<void> {
    const { count } = await this.prisma.tab.deleteMany({
      where: { id, ownerId },
    });
    if (count === 0) throw notFound();
  }
}
