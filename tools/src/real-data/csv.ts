/**
 * Reads the CSV files of the real data (Echte Daten, issue #204). Both sources use commas, and
 * double quotes only around values that contain a comma, a quote or a line break.
 */

/** The records of a CSV text, one at a time because the files have up to a million lines. */
function* records(text: string): Generator<string[]> {
  let record: string[] = [];
  let value = "";
  let isQuoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text.charAt(index);
    if (isQuoted) {
      if (char !== '"') {
        value += char;
      } else if (text.charAt(index + 1) === '"') {
        value += '"';
        index += 1;
      } else {
        isQuoted = false;
      }
    } else if (char === '"' && value === "") {
      isQuoted = true;
    } else if (char === ",") {
      record.push(value);
      value = "";
    } else if (char === "\n") {
      record.push(value.endsWith("\r") ? value.slice(0, -1) : value);
      yield record;
      record = [];
      value = "";
    } else {
      value += char;
    }
  }
  if (value !== "" || record.length > 0) {
    record.push(value);
    yield record;
  }
}

export type Row<C extends string> = { readonly [K in C]: string };

/** The wanted columns of every row; missing cells at the end of a row are empty. */
export function* readRows<C extends string>(
  text: string,
  columns: readonly C[],
): Generator<Row<C>> {
  let places: (readonly [C, number])[] | null = null;
  for (const record of records(text)) {
    if (places === null) {
      places = columns.map((column) => {
        const place = record.indexOf(column);
        if (place === -1) {
          throw new Error(`Column ${column} is missing, found: ${record.join(", ")}.`);
        }
        return [column, place] as const;
      });
      continue;
    }
    // `fromEntries` only knows string keys; `places` holds every wanted column.
    yield Object.fromEntries(
      places.map(([column, place]) => [column, record[place] ?? ""]),
    ) as Row<C>;
  }
}
