import type { OnThisDayFact, OnThisDayFactLinkInput } from "@sarpbc/types";
import type { OnThisDayFactFields } from "../domain/on-this-day-fact";

export interface OnThisDayFactStore {
  list: () => Promise<OnThisDayFact[]>;
  onDay: (month: number, day: number) => Promise<OnThisDayFact[]>;
  find: (id: string) => Promise<OnThisDayFact | null>;
  linkExists: (link: OnThisDayFactLinkInput) => Promise<boolean>;
  save: (id: string, fields: OnThisDayFactFields) => Promise<void>;
  remove: (id: string) => Promise<boolean>;
}
