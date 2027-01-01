/** Rows of a CSV file. Quoted cells may hold commas, line breaks and doubled quotes. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  const cells = /(?:"((?:[^"]|"")*)"|([^,\r\n]*))(,|\r\n|\n|\r|$)/g;

  for (const [, quoted, plain, end] of text.replace(/^\uFEFF/, "").matchAll(cells)) {
    row.push(quoted === undefined ? (plain ?? "").trim() : quoted.replaceAll('""', '"'));

    if (end === ",") {
      continue;
    }

    if (row.some(Boolean)) {
      rows.push(row);
    }

    row = [];
  }

  return rows;
}

const cell = (value: string) =>
  /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;

export const toCsv = (rows: string[][]) =>
  rows.map((row) => `${row.map(cell).join(",")}\n`).join("");

/**
 * Reads columns by their name in the first row. Mastodon writes some names with a "#".
 * A file without a header has only the first of `names`.
 */
export function readColumns<T extends string>(text: string, names: readonly [T, ...T[]]) {
  const rows = parseCsv(text);
  const header = (rows[0] ?? []).map((name) => name.replace(/^#/, "").toLowerCase());
  const hasHeader = header.includes(names[0].toLowerCase());
  // Without a header, only the first cell of each row counts.
  const columnOf = (name: T) => {
    if (hasHeader) {
      return header.indexOf(name.toLowerCase());
    }

    return name === names[0] ? 0 : -1;
  };

  return (hasHeader ? rows.slice(1) : rows).map(
    (row) =>
      Object.fromEntries(names.map((name) => [name, row[columnOf(name)] ?? ""])) as Record<
        T,
        string
      >,
  );
}
