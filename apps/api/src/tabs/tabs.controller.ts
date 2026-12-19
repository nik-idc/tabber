import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  UseGuards,
} from "@nestjs/common";
import type {
  CloudTab,
  CloudTabSummary,
  SavedScore,
} from "@tabber/shared/tabs";
import type { AuthUser } from "../auth/auth-user.js";
import { AuthGuard, OptionalAuthGuard } from "../auth/auth.guard.js";
import { CurrentUser, OptionalUser } from "../auth/current-user.decorator.js";
import {
  createTabSchema,
  moveTabSchema,
  saveScoreSchema,
  updateTabSchema,
  type CreateTabInput,
  type MoveTabInput,
  type SaveScoreInput,
  type UpdateTabInput,
} from "./tabs.schemas.js";
import { TabsService } from "./tabs.service.js";

/**
 * Tabs stored on the server. Everything but opening a tab needs a login.
 * Bodies with a score can be large and zipped (see app.setup.ts).
 *
 * `ParseUUIDPipe` answers 400 for an id that isn't a UUID, before the
 * database sees it.
 */
@Controller("tabs")
export class TabsController {
  constructor(private readonly tabs: TabsService) {}

  /** The logged-in user's tabs, without scores. */
  @Get()
  @UseGuards(AuthGuard)
  list(@CurrentUser() user: AuthUser): Promise<CloudTabSummary[]> {
    return this.tabs.list(user.id);
  }

  @Post()
  @UseGuards(AuthGuard)
  create(
    @CurrentUser() user: AuthUser,
    @Body({ schema: createTabSchema }) body: CreateTabInput,
  ): Promise<CloudTabSummary> {
    return this.tabs.create(user.id, body.score);
  }

  /** Works without a login too, for tabs that aren't private. */
  @Get(":id")
  @UseGuards(OptionalAuthGuard)
  get(
    @Param("id", ParseUUIDPipe) id: string,
    @OptionalUser() user: AuthUser | undefined,
  ): Promise<CloudTab> {
    return this.tabs.get(id, user?.id);
  }

  // PATCH changes only the fields that are sent; PUT (below) replaces the
  // whole score.
  @Patch(":id")
  @UseGuards(AuthGuard)
  update(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body({ schema: updateTabSchema }) body: UpdateTabInput,
  ): Promise<CloudTabSummary> {
    return this.tabs.update(id, user.id, body);
  }

  @Put(":id/score")
  @UseGuards(AuthGuard)
  saveScore(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body({ schema: saveScoreSchema }) body: SaveScoreInput,
  ): Promise<SavedScore> {
    return this.tabs.saveScore(id, user.id, body);
  }

  @Post(":id/move")
  @HttpCode(204)
  @UseGuards(AuthGuard)
  async move(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
    @Body({ schema: moveTabSchema }) body: MoveTabInput,
  ): Promise<void> {
    await this.tabs.move(id, user.id, body.toIndex);
  }

  @Delete(":id")
  @HttpCode(204)
  @UseGuards(AuthGuard)
  async delete(
    @Param("id", ParseUUIDPipe) id: string,
    @CurrentUser() user: AuthUser,
  ): Promise<void> {
    await this.tabs.delete(id, user.id);
  }
}
