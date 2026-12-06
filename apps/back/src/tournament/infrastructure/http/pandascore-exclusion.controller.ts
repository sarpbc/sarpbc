import { Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseIntPipe } from "@nestjs/common";
import { PANDASCORE_EXCLUSION_KINDS } from "@sarpbc/types";
import { z } from "zod";
import { InvalidInputError } from "../../../common/domain/errors/invalid-input-error";
import { PandascoreExclusionService } from "../../application/pandascore-exclusion.service";
import { StaffOnly } from "../../../user/infrastructure/http/decorator/staff-only.decorator";

const exclusionKind = z.enum(PANDASCORE_EXCLUSION_KINDS);

@Controller("pandascore-exclusions")
@StaffOnly("tournaments.manage")
export class PandascoreExclusionController {
  constructor(private readonly exclusions: PandascoreExclusionService) {}

  @Get()
  async list() {
    return { exclusions: await this.exclusions.list() };
  }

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
