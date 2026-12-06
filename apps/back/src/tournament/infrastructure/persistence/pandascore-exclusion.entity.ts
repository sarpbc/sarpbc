import { defineEntity, p } from "@mikro-orm/core";
import type { PandascoreExclusionKind } from "@sarpbc/types";
import { User } from "../../../user/infrastructure/user-persistence";

export class PandascoreExclusion {
  kind!: PandascoreExclusionKind;
  pandascoreId!: number;
  name!: string;
  excludedBy: User | null = null;
  createdAt = new Date();
}

export const PandascoreExclusionSchema = defineEntity({
  class: PandascoreExclusion,
  properties: {
    createdAt: p.datetime().type("timestamptz").defaultRaw("now()"),
    excludedBy: p.manyToOne(User).nullable().deleteRule("set null"),
    kind: p.string().$type<PandascoreExclusionKind>().primary(),
    name: p.text(),
    pandascoreId: p.integer().primary(),
  },
});
