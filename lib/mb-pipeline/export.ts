import { readFile } from "node:fs/promises";
import path from "node:path";
import JSZip from "jszip";
import { categories, effectiveOutcome, rankedPortfolios, workbookAction, type Category, type Pipeline } from "./model";

// These worksheets come from the bundled, cleared copy of the analyser.
const membersSheet = "xl/worksheets/sheet2.xml";
const pipelineSheet = "xl/worksheets/sheet3.xml";
const firstMemberRow = 4;
const templateLastMemberRow = 200;
const extraHeaders = ["First preference", "Second preference", "Follow-up owner", "Review status"];

function xml(value: string) {
  return value.replace(/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function textCell(address: string, style: string, value: string) {
  return value
    ? `<c r="${address}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`
    : `<c r="${address}" s="${style}"/>`;
}

function appendColumns(row: string, number: number, values: string[], style: string) {
  const cells = values.map((value, index) => textCell(`${"KLMN"[index]}${number}`, style, value));
  return row.replace("</row>", () => `${cells.join("")}</row>`);
}

export async function buildPipelineWorkbook(pipeline: Pipeline) {
  const filename = path.join(process.cwd(), "lib", "mb-pipeline", "template.xlsx");
  const workbook = await JSZip.loadAsync(await readFile(filename));
  const [membersTemplate, pipelineTemplate] = await Promise.all([
    workbook.file(membersSheet)!.async("string"),
    workbook.file(pipelineSheet)!.async("string"),
  ]);
  const outcomes = pipeline.members.map((member) => ({ member, ...effectiveOutcome(member) }));
  const lastMemberRow = Math.max(templateLastMemberRow, outcomes.length + firstMemberRow - 1);
  const grouped = new Map<Category, string[]>(categories.map((category) => [category, []]));
  for (const { member, category } of outcomes) {
    if (category) grouped.get(category)!.push(member.name);
  }

  function fillMemberRow(row: string, number: number) {
    const outcome = outcomes[number - firstMemberRow];
    if (!outcome) return row;
    const { member, category, subtype, target } = outcome;
    const review = member.review;
    const values: Record<string, string> = {
      A: member.name, B: member.portfolio, C: review?.role ?? "", D: review?.tenure ?? "",
      E: review?.notes ?? "", F: category ? `Category ${category}` : "", G: subtype,
      I: target, J: review?.wayforward ?? "",
    };
    const filled = row.replace(/<c r="([A-J])(\d+)" s="(\d+)"[^>]*?(?:\/>|>.*?<\/c>)/g, (cell, column: string, rowNumber: string, style: string) => {
      if (column === "H") {
        return cell.replace(/<v>.*?<\/v>/, () => `<v>${xml(workbookAction(category, subtype, target))}</v>`);
      }
      return textCell(`${column}${rowNumber}`, style, values[column]);
    });
    return appendColumns(filled, number, [
      rankedPortfolios(member.preferences, 1).join(", "),
      rankedPortfolios(member.preferences, 2).join(", "),
      review?.owner ?? "",
      review?.category ? "Confirmed" : category ? "Suggested" : "Uncategorised",
    ], "22");
  }

  const memberRows = membersTemplate.replace(/<row r="(\d+)"[^>]*>.*?<\/row>/g, (row, address: string) => {
    const number = Number(address);
    if (number === 3) return appendColumns(row, number, extraHeaders, "14");
    if (number < firstMemberRow) return row;
    const filled = fillMemberRow(row, number);
    if (number !== templateLastMemberRow) return filled;
    const extended = Array.from({ length: lastMemberRow - number }, (_, index) => {
      const next = number + index + 1;
      const blank = row.replace(/\br="([A-Z]*)200"/g, (_, column: string) => `r="${column}${next}"`);
      return fillMemberRow(blank, next);
    });
    return filled + extended.join("");
  }).replace(/(\b(?:ref|sqref)="[A-J]4:[A-J])200"/g, (_, range: string) => `${range}${lastMemberRow}"`)
    .replace(/\bCat (\d(?:\.\d)?)(?=&quot;)/g, "Category $1")
    .replace("</cols>", '<col min="11" max="14" width="24" customWidth="1"/></cols>');
  workbook.file(membersSheet, memberRows);

  const lastListRow = Math.max(100, outcomes.length + 5);
  function categoryCells(row: number) {
    return categories.map((category, index) => {
      const column = "ABCDE"[index];
      const address = `${column}${row}`;
      const names = grouped.get(category)!;
      const memberNames = `Members!$A$4:$A$${lastMemberRow}`;
      const memberCategories = `Members!$F$4:$F$${lastMemberRow}`;
      const formula = `IFERROR(INDEX(${memberNames},SMALL(IF(${memberCategories}="Category ${category}",ROW(${memberNames})-3),${row - 5})),"")`;
      return `<c r="${address}" s="${55 + index}" t="str"><f t="array" ref="${address}">${xml(formula)}</f><v>${xml(names[row - 6] ?? "")}</v></c>`;
    }).join("");
  }

  const summary = pipelineTemplate.replace(/<row r="(\d+)"[^>]*>.*?<\/row>/g, (row, address: string) => {
    const number = Number(address);
    if (number === 1) {
      return row.replace(/<c r="A1" s="(\d+)"[^>]*>.*?<\/c>/, (_, style: string) =>
        textCell("A1", style, "Names and counts update from the categories in the Members sheet."));
    }
    if (number === 4) {
      return row.replace(/(<c r="([A-E])4"[^>]*>.*?<\/f>)<v>.*?<\/v>/g, (_, formula: string, column: string) =>
        `${formula}<v>${grouped.get(categories["ABCDE".indexOf(column)])!.length}</v>`);
    }
    if (number < 6 || number > lastListRow) return row;
    return row.replace(/<c r="[A-E]\d+"[^>]*?(?:\/>|>.*?<\/c>)/g, "")
      .replace(/^(<row[^>]*>)/, (_, opening: string) => opening + categoryCells(number));
  }).replace("</sheetData>", () => {
    const extra = Array.from({ length: Math.max(0, lastListRow - 1000) }, (_, index) => {
      const row = index + 1001;
      return `<row r="${row}">${categoryCells(row)}</row>`;
    });
    return extra.join("") + "</sheetData>";
  });
  workbook.file(pipelineSheet, summary);
  return workbook.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}
