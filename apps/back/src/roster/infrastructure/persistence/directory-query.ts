import type { DirectorySearchProps } from "../../application/ports";

const namePattern = (name: string | undefined, start: string | undefined) => {
  if (name !== undefined && name !== "") {
    return `%${name}%`;
  }

  return start !== undefined && start !== "" ? `${start}%` : null;
};

/** A name search wins over a first-letter filter; both leave out merged duplicates. */
export const directoryQuery = ({ name, start, limit, offset }: Partial<DirectorySearchProps>) => {
  const pattern = namePattern(name, start);

  return {
    page: { limit: limit ?? 25, offset: offset ?? 0, orderBy: { name: "asc" as const } },
    where: { ...(pattern !== null && { name: { $ilike: pattern } }), mergedInto: null },
  };
};
