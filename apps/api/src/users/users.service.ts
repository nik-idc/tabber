import { randomUUID } from "node:crypto";
import { Injectable, Logger, NotFoundException } from "@nestjs/common";
import type { UpdateAccountInput } from "@tabber/shared/auth";
import type { Account, Profile } from "@tabber/shared/users";
import { AUTH_USER_FIELDS, toAccount } from "../auth/auth-user.js";
import { Visibility } from "../generated/prisma/client.js";
import { PrismaService } from "../prisma/prisma.service.js";
import { FileStorage } from "../storage/file-storage.js";
import { toAvatarImage } from "./avatar-image.js";

/** Profiles, and the changes users make to their own. */
@Injectable()
export class UsersService {
  private readonly logger = new Logger("Users");

  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FileStorage,
  ) {}

  /**
   * The public profile, with the user's public tabs. Accounts whose email
   * isn't confirmed yet have no profile.
   */
  async profile(username: string): Promise<Profile> {
    const user = await this.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
      select: {
        username: true,
        displayName: true,
        avatarKey: true,
        createdAt: true,
        emailVerifiedAt: true,
        tabs: {
          where: { visibility: Visibility.PUBLIC, deletedAt: null },
          select: {
            id: true,
            title: true,
            artist: true,
            createdAt: true,
            updatedAt: true,
          },
          orderBy: { updatedAt: "desc" },
        },
      },
    });
    if (!user?.emailVerifiedAt) {
      throw new NotFoundException("This user doesn't exist.");
    }
    return {
      username: user.username,
      displayName: user.displayName,
      avatarUrl: user.avatarKey && this.files.url(user.avatarKey),
      createdAt: user.createdAt.toISOString(),
      tabs: user.tabs.map((tab) => ({
        ...tab,
        createdAt: tab.createdAt.toISOString(),
        updatedAt: tab.updatedAt.toISOString(),
      })),
    };
  }

  /**
   * Whether nobody has this username yet. Accounts that aren't confirmed
   * yet count: the name is theirs once they confirm.
   */
  async isUsernameFree(username: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({
      where: { username },
      select: { id: true },
    });
    return user === null;
  }

  async update(userId: string, changes: UpdateAccountInput): Promise<Account> {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: changes,
      select: AUTH_USER_FIELDS,
    });
    return toAccount(user, this.files);
  }

  /**
   * Replaces the profile picture. The new file is saved before the database
   * points to it, and the old one is deleted after, so the profile never
   * points to a missing file.
   */
  async setAvatar(userId: string, upload: Buffer): Promise<Account> {
    const image = await toAvatarImage(upload);
    // A new key for every picture, so a URL never shows a different image
    // and can be cached forever.
    const key = `avatars/${userId}/${randomUUID()}.webp`;
    await this.files.put(key, image, "image/webp");

    const { avatarKey: oldKey } = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { avatarKey: true },
    });
    let user;
    try {
      user = await this.prisma.user.update({
        where: { id: userId },
        data: { avatarKey: key },
        select: AUTH_USER_FIELDS,
      });
    } catch (error) {
      await this.deleteFile(key);
      throw error;
    }
    if (oldKey) await this.deleteFile(oldKey);
    return toAccount(user, this.files);
  }

  async removeAvatar(userId: string): Promise<Account> {
    const { avatarKey } = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { avatarKey: true },
    });
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { avatarKey: null },
      select: AUTH_USER_FIELDS,
    });
    if (avatarKey) await this.deleteFile(avatarKey);
    return toAccount(user, this.files);
  }

  /**
   * Deletes a file nothing points to anymore. If that fails, the file is
   * only left over, which harms nobody, so the request still succeeds.
   */
  private async deleteFile(key: string): Promise<void> {
    try {
      await this.files.delete(key);
    } catch (error) {
      this.logger.error(`Couldn't delete ${key}`, error);
    }
  }
}
