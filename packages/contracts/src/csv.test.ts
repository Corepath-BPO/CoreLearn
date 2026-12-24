import { describe, expect, it } from "vitest";

import { csvCell, toCsv } from "./csv";

describe("csvCell", () => {
  it("leaves plain text alone", () => {
    expect(csvCell("Ada Lovelace")).toBe("Ada Lovelace");
  });

  it("quotes a value with a comma, a quote or a line break", () => {
    expect(csvCell("Safety, part 2")).toBe('"Safety, part 2"');
    expect(csvCell('The "new" one')).toBe('"The ""new"" one"');
    expect(csvCell("two\nlines")).toBe('"two\nlines"');
  });

  it.each(["=1+1", "+1", "-1", "@SUM(A1)", "\tx", "\rx"])(
    "defuses %j, which a spreadsheet would run as a formula",
    (value) => {
      expect(csvCell(value).replace(/^"/, "")).toMatch(/^'/);
    },
  );

  it("defuses a formula that also needs quoting", () => {
    expect(csvCell('=HYPERLINK("http://x.example","Ada")')).toBe(
      `"'=HYPERLINK(""http://x.example"",""Ada"")"`,
    );
  });
});

describe("toCsv", () => {
  it("joins cells and rows, ending every line", () => {
    expect(
      toCsv([
        ["Name", "Score"],
        ["=cmd", "90"],
      ]),
    ).toBe("Name,Score\r\n'=cmd,90\r\n");
  });
});
