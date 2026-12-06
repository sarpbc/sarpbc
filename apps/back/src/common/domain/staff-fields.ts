import { parseDataSourceUrl } from "./data-source";
import { InvalidInputError } from "./errors/invalid-input-error";

/** A provider-synced entity remembers which of its fields staff corrected; the sync keeps those. */
export interface StaffCorrected<Field extends string> {
  staffFields: Field[];
}

export const isStaffField = <Field extends string>(entity: StaffCorrected<Field>, field: Field) =>
  entity.staffFields.includes(field);

export const markStaffFields = <Field extends string>(
  entity: StaffCorrected<Field>,
  fields: readonly Field[],
) => {
  entity.staffFields = [...new Set([...entity.staffFields, ...fields])].toSorted();
};

type FieldValue = string | Date | null;

const sameValue = (current: FieldValue, next: FieldValue) =>
  current instanceof Date && next instanceof Date
    ? current.getTime() === next.getTime()
    : current === next;

const changedFields = <Field extends string>(
  changes: readonly (readonly [Field, FieldValue, FieldValue | undefined])[],
) =>
  changes.flatMap(([field, current, next]) =>
    next === undefined || sameValue(current, next) ? [] : [field],
  );

/** The source a correction of provider data records: the one sent, else the entity's recorded one. */
export const correctionSource = (recorded: string | null, given: string | null | undefined) => {
  const url = given === undefined ? recorded : parseDataSourceUrl(given);

  if (url === null) {
    throw new InvalidInputError(
      "Correcting PandaScore data needs a sourceUrl: the official rules, an organiser announcement or a VOD.",
    );
  }

  return url;
};

/** Marks the provider values a patch changes as staff corrections, which require a source. */
export const recordCorrection = <Field extends string>(
  entity: StaffCorrected<Field> & { sourceUrl: string | null },
  changes: readonly (readonly [Field, FieldValue, FieldValue | undefined])[],
  sourceUrl: string | null | undefined,
) => {
  const fields = changedFields(changes);

  if (fields.length === 0) {
    return;
  }

  entity.sourceUrl = correctionSource(entity.sourceUrl, sourceUrl);
  markStaffFields(entity, fields);
};
