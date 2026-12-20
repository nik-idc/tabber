import {
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import type { SerializedScoreV1 } from "@atikincode/tabui";
import {
  DEFAULT_TAB_TITLE,
  TRASH_DAYS,
  type CloudTab,
  type CloudTabSummary,
  type SavedScore,
  type TrashedCloudTab,
  type Visibility,
} from "@tabber/shared/tabs";
import {
  Visibility as DbVisibility,
  Prisma,
} from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { FileStorage } from "../storage/file-storage.js";
import { ScoreCheckerService } from "./score-checker.service.js";
import type {
  CreateTabInput,
  SaveScoreInput,
  UpdateTabInput,
} from "./tabs.schemas.js";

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

const DAY_MS = 24 * 60 * 60 * 1000;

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
 * A date sent by the browser, but never later than now: the browser's clock
 * may be ahead. Undefined stays undefined, so the database uses now.
 */
function notInFuture(iso: string | undefined): Date | undefined {
  if (iso === undefined) return undefined;
  const now = new Date();
  const date = new Date(iso);
  return date > now ? now : date;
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
    private readonly files: FileStorage,
  ) {}

  /** The owner's tabs, in their custom order. Tabs in the trash are left out. */
  async list(ownerId: string): Promise<CloudTabSummary[]> {
    const rows = await this.prisma.tab.findMany({
      where: { ownerId, deletedAt: null },
      select: SUMMARY_FIELDS,
      orderBy: { position: "asc" },
    });
    return rows.map(toSummary);
  }

  /**
   * Creates a tab from a score. It goes first in the custom order. A tab
   * moved from the browser also brings its id and dates. Refused with 409 if
   * the id is taken.
   */
  async create(
    ownerId: string,
    { score, id, createdAt, updatedAt }: CreateTabInput,
  ): Promise<CloudTabSummary> {
    const checked = withTitleAndArtist(await this.scores.check(score));
    // Tabs in the trash count too: one restored later keeps its old
    // position, and this way it doesn't share it with the new tab.
    const first = await this.prisma.tab.findFirst({
      where: { ownerId },
      select: { position: true },
      orderBy: { position: "asc" },
    });
    let row;
    try {
      row = await this.prisma.tab.create({
        data: {
          id,
          ownerId,
          ...checked,
          position: first ? first.position - 1 : 0,
          createdAt: notInFuture(createdAt),
          updatedAt: notInFuture(updatedAt),
        },
        select: SUMMARY_FIELDS,
      });
    } catch (error) {
      // P2002: a unique column clashed, here the id.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        throw new ConflictException("A tab with this id already exists.");
      }
      throw error;
    }
    return toSummary(row);
  }

  /**
   * A tab with its score, for its owner, or for anyone if it isn't private.
   * `viewerId` is the logged-in user, if any. A tab in the trash opens only
   * for its owner, who can restore it.
   */
  async get(id: string, viewerId: string | undefined): Promise<CloudTab> {
    const row = await this.prisma.tab.findUnique({
      where: { id },
      select: {
        ...SUMMARY_FIELDS,
        score: true,
        ownerId: true,
        owner: { select: { username: true, avatarKey: true } },
        deletedAt: true,
      },
    });
    const isOwner = row !== null && row.ownerId === viewerId;
    const hidden =
      row?.visibility === DbVisibility.PRIVATE || row?.deletedAt != null;
    if (!row || (hidden && !isOwner)) throw notFound();
    const { score, ownerId: _ownerId, owner, deletedAt, ...summary } = row;
    return {
      ...toSummary(summary),
      score,
      isOwner,
      ownerUsername: owner.username,
      ownerAvatarUrl: owner.avatarKey && this.files.url(owner.avatarKey),
      deletedAt: deletedAt?.toISOString() ?? null,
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
      where: { id, ownerId, deletedAt: null },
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
      where: { id, revision: tab.revision, deletedAt: null },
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
      where: { id, ownerId, deletedAt: null },
      select: { revision: true },
    });
    if (!tab) throw notFound();
    if (tab.revision !== revision) throw conflict(tab.revision);

    const checked = withTitleAndArtist(await this.scores.check(score));
    const updatedAt = new Date();
    // The revision is checked again: another save may have finished while
    // TabUI was reading this one.
    const { count } = await this.prisma.tab.updateMany({
      where: { id, revision, deletedAt: null },
      data: { ...checked, revision: { increment: 1 }, updatedAt },
    });
    if (count === 0) {
      const current = await this.prisma.tab.findFirst({
        where: { id, deletedAt: null },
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
        where: { ownerId, deletedAt: null },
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

  /** Moves a tab to the trash. */
  async trash(id: string, ownerId: string): Promise<void> {
    const { count } = await this.prisma.tab.updateMany({
      where: { id, ownerId, deletedAt: null },
      data: { deletedAt: new Date() },
    });
    if (count === 0) throw notFound();
  }

  /** The owner's tabs in the trash, the most recently deleted first. */
  async listTrash(ownerId: string): Promise<TrashedCloudTab[]> {
    const rows = await this.prisma.tab.findMany({
      where: { ownerId, deletedAt: { not: null } },
      select: { ...SUMMARY_FIELDS, deletedAt: true },
      orderBy: { deletedAt: "desc" },
    });
    return rows.map(({ deletedAt, ...row }) => {
      // Can't happen: only tabs in the trash were asked for. But Prisma's
      // types don't know that, and if it ever did happen, this says where.
      if (!deletedAt) throw new Error(`Tab ${row.id} has no deletedAt.`);
      return { ...toSummary(row), deletedAt: deletedAt.toISOString() };
    });
  }

  /**
   * Takes a tab out of the trash. It keeps its old place in the custom
   * order and its visibility.
   */
  async restore(id: string, ownerId: string): Promise<CloudTabSummary> {
    const { count } = await this.prisma.tab.updateMany({
      where: { id, ownerId, deletedAt: { not: null } },
      data: { deletedAt: null },
    });
    if (count === 0) throw notFound();
    const row = await this.prisma.tab.findUniqueOrThrow({
      where: { id },
      select: SUMMARY_FIELDS,
    });
    return toSummary(row);
  }

  /** Takes every tab out of the owner's trash, each back to its old place. */
  async restoreAll(ownerId: string): Promise<void> {
    await this.prisma.tab.updateMany({
      where: { ownerId, deletedAt: { not: null } },
      data: { deletedAt: null },
    });
  }

  /** Deletes a tab in the trash for good. Tabs not in the trash are kept. */
  async deleteForever(id: string, ownerId: string): Promise<void> {
    const { count } = await this.prisma.tab.deleteMany({
      where: { id, ownerId, deletedAt: { not: null } },
    });
    if (count === 0) throw notFound();
  }

  /** Deletes every tab in the owner's trash for good. */
  async emptyTrash(ownerId: string): Promise<void> {
    await this.prisma.tab.deleteMany({
      where: { ownerId, deletedAt: { not: null } },
    });
  }

  /**
   * Deletes, for every user, the tabs that have been in the trash for more
   * than TRASH_DAYS. Returns how many.
   */
  async purgeTrash(): Promise<number> {
    const { count } = await this.prisma.tab.deleteMany({
      where: { deletedAt: { lt: new Date(Date.now() - TRASH_DAYS * DAY_MS) } },
    });
    return count;
  }
}
