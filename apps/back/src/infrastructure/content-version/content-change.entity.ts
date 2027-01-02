import { defineEntity, p } from "@mikro-orm/core";

export class ContentChange {
  id!: string;
}

export const ContentChangeSchema = defineEntity({
  class: ContentChange,
  properties: {
    id: p.bigint().primary(),
  },
});
