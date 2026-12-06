import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  UseGuards,
} from "@nestjs/common";
import { PANDASCORE_EXCLUSION_KINDS } from "@sarpbc/types";
import { z } from "zod";
import { AuthGuard } from "../../../auth/infrastructure/http/auth.guard";
import { InvalidInputError } from "../../../common/domain/errors/invalid-input-error";
import { RequirePermissions } from "../../../user/infrastructure/http/decorator/require-permissions.decorator";
import { PermissionGuard } from "../../../user/infrastructure/http/user.guard";
import { PandascoreExclusionService } from "../../application/pandascore-exclusion.service";

const exclusionKind = z.enum(PANDASCORE_EXCLUSION_KINDS);

@Controller("pandascore-exclusions")
export class PandascoreExclusionController {
  constructor(private readonly exclusions: PandascoreExclusionService) {}

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Get()
  async list() {
    return { exclusions: await this.exclusions.list() };
  }

  @RequirePermissions("tournaments.manage")
  @UseGuards(AuthGuard, PermissionGuard)
  @Delete(":kind/:pandascoreId")
  @HttpCode(HttpStatus.NO_CONTENT)
  async lift(
    @Param("kind") kind: string,
    @Param("pandascoreId", ParseIntPipe) pandascoreId: number,
  ) {
    const parsed = exclusionKind.safeParse(kind);

    if (!parsed.success) {
      throw new InvalidInputError(`Unknown exclusion kind "${kind}"; use tournament or serie.`);
    }

    await this.exclusions.lift({ kind: parsed.data, pandascoreId });
  }
}
