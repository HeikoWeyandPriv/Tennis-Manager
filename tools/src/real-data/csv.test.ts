import { describe, expect, it } from "vitest";
import { readRows } from "./csv.ts";

const COLUMNS = ["id", "note"] as const;

describe("readRows", () => {
  it("returns only the wanted columns, in any order of the file", () => {
    expect([...readRows("note,other,id\nx,y,1\nz,w,2\n", COLUMNS)]).toEqual([
      { id: "1", note: "x" },
      { id: "2", note: "z" },
    ]);
  });

  it("understands quotes, Windows line ends and a missing last line end", () => {
    const text = 'id,note\r\n1,"a, ""b""\nc"\r\n2,d "e"';
    expect([...readRows(text, COLUMNS)]).toEqual([
      { id: "1", note: 'a, "b"\nc' },
      { id: "2", note: 'd "e"' },
    ]);
  });

  it("fills missing cells at the end of a row", () => {
    expect([...readRows("id,note\n1\n", COLUMNS)]).toEqual([{ id: "1", note: "" }]);
  });

  it("names a missing column", () => {
    expect(() => [...readRows("id,text\n1,a\n", COLUMNS)]).toThrow("Column note is missing");
  });
});
