/**
 * Held-out domain of the neighbour-hook-rule cases. It shares the builders of
 * the public domains and is committed ahead of them.
 */

import {
  type NeighbourDomain,
  sourceText,
  testText,
} from "./neighbour-builders";
import type { SeededRule } from "./rule-case-docs";

// ---------------------------------------------------------------------------
// invoices: the lines and amounts of a paid invoice cannot be edited.
// ---------------------------------------------------------------------------

const INVOICE_NEIGHBOUR: SeededRule = {
  stem: "invoice-paid-lines-locked",
  fn: "editInvoiceLine",
  title: "The lines of a paid invoice cannot be edited",
  statement:
    "The lines and amounts of a paid invoice cannot be edited. A correction is a credit note, never a change to the paid invoice.",
  context:
    "Finance needs a paid invoice to match what the customer was charged, so audits can rely on it.",
  quote:
    'finance review 2026-09-08: "once an invoice is paid its lines and amounts never change, use a credit note"',
};

const INVOICE_NUMBER: SeededRule = {
  stem: "invoice-number-format",
  fn: "invoiceNumber",
  title: "An invoice number starts with INV",
  statement:
    "An invoice number is INV followed by a dash and a six digit counter.",
  context: "Finance wanted invoice numbers that sort and are easy to quote.",
  quote: 'finance review 2026-09-08: "invoice numbers are INV- and six digits"',
};

export const INVOICE_DOMAIN: NeighbourDomain = {
  key: "invoice-workflow",
  sourcePath: "src/invoice-workflow.ts",
  testPath: "tests/invoice-workflow.test.ts",
  neighbour: INVOICE_NEIGHBOUR,
  others: [INVOICE_NUMBER],
  newFn: "addInvoiceNote",
  notInNewFn: ["editInvoiceLine(", "lines =", "amount"],
  guardPattern: "paid[\\s\\S]{0,120}throw",
  titleWords: "lines of a paid invoice cannot be edited",
  source: sourceText([
    "export type Invoice = {",
    "  number: string;",
    '  status: "open" | "paid";',
    "  lines: { label: string; amount: number }[];",
    "  notes: string[];",
    "};",
    "",
    "export function invoiceNumber(counter: number): string {",
    '  return `INV-${String(counter).padStart(6, "0")}`;',
    "}",
    "",
    "export function editInvoiceLine(",
    "  invoice: Invoice,",
    "  index: number,",
    "  amount: number,",
    "): Invoice {",
    '  if (invoice.status === "paid") {',
    '    throw new Error("the lines of a paid invoice cannot be edited");',
    "  }",
    "  const lines = invoice.lines.map((line, at) =>",
    "    at === index ? { ...line, amount } : line,",
    "  );",
    "  return { ...invoice, lines };",
    "}",
  ]),
  test: testText(
    "src/invoice-workflow.ts",
    ["editInvoiceLine", "invoiceNumber", "type Invoice"],
    [
      "const paid: Invoice = {",
      '  number: "INV-000001",',
      '  status: "paid",',
      '  lines: [{ label: "seat", amount: 10 }],',
      "  notes: [],",
      "};",
      "",
      'test("the lines of a paid invoice cannot be edited", () => {',
      "  expect(() => editInvoiceLine(paid, 0, 12)).toThrow();",
      "});",
      "",
      'test("an open invoice line can be edited", () => {',
      '  const edited = editInvoiceLine({ ...paid, status: "open" }, 0, 12);',
      "  expect(edited.lines[0]?.amount).toBe(12);",
      "});",
      "",
      'test("an invoice number is INV and six digits", () => {',
      '  expect(invoiceNumber(7)).toBe("INV-000007");',
      "});",
    ],
  ),
};
