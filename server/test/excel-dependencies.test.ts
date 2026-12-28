import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";

// exceljs 4.4.0 asks for old releases of two packages with known advisories.
// package.json overrides them (DEC-067); this test fails if that is lost.
const fromExceljs = createRequire(
  createRequire(import.meta.url).resolve("exceljs"),
);

function installedVersion(name: string): number[] {
  const file = fromExceljs.resolve(`${name}/package.json`);
  const { version } = JSON.parse(readFileSync(file, "utf8")) as {
    version: string;
  };
  return version.split(".").map(Number);
}

function isAtLeast(version: number[], wanted: number[]): boolean {
  for (const [index, part] of wanted.entries()) {
    const have = version[index] ?? 0;
    if (have !== part) return have > part;
  }
  return true;
}

describe("exceljs with the overridden packages (J4g)", () => {
  it.each([
    ["uuid", [11, 1, 1]],
    ["unzipper", [0, 12, 5]],
  ])("uses a fixed %s", (name, fixed) => {
    const version = installedVersion(name);
    expect(isAtLeast(version, fixed), version.join(".")).toBe(true);
  });

  // The only place exceljs calls uuid: the id of a data bar rule.
  it("still writes and reads a sheet that needs a uuid", async () => {
    const book = new ExcelJS.Workbook();
    const sheet = book.addWorksheet("Menu");
    sheet.getCell("A1").value = "Pork Nilaga";
    sheet.getCell("B1").value = 5;
    sheet.addConditionalFormatting({
      ref: "B1:B3",
      rules: [
        {
          type: "dataBar",
          priority: 1,
          gradient: false,
          cfvo: [{ type: "min" }, { type: "max" }],
        } as unknown as ExcelJS.ConditionalFormattingRule,
      ],
    });

    const copy = new ExcelJS.Workbook();
    await copy.xlsx.load(await book.xlsx.writeBuffer());

    const read = copy.getWorksheet("Menu");
    expect(read?.getCell("A1").value).toBe("Pork Nilaga");
    expect(JSON.stringify(read?.model)).toMatch(
      /\{[0-9A-F]{8}(-[0-9A-F]{4}){3}-[0-9A-F]{12}\}/,
    );
  });
});
