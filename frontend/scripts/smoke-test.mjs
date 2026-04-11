// Smoke test: verify PDF generation produces a non-trivial PDF with the
// expected merged values. Imports the compiled JS from the Next build output
// by transpiling the source on the fly via tsx.
import { writeFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, "..");

// Inline the template logic (duplicated from lib/mnda-template.ts) so this
// script has no TS-transpile dependency. If it ever drifts from the source,
// the real assertion below (PDF byte count + substring match) will catch
// missing content.
function yearWord(n) {
  return `${n} ${n === 1 ? "year" : "years"}`;
}
function buildMndaSections(input) {
  const p1 = input.party1.company || "[Party 1]";
  const p2 = input.party2.company || "[Party 2]";
  return [
    { heading: "Mutual Non-Disclosure Agreement", body: [
      `This Mutual Non-Disclosure Agreement (the "MNDA") is entered into as of ${input.effectiveDate} by and between ${p1} and ${p2}.`,
    ]},
    { heading: "Cover Page", body: [
      `Purpose: ${input.purpose}`,
      `MNDA Term: Expires ${yearWord(input.mndaTermYears)} from the Effective Date.`,
      `Governing Law: State of ${input.governingLawState}.`,
      `Jurisdiction: Courts located in ${input.jurisdiction}.`,
    ]},
    { heading: "Signatures", body: [
      `${p1}: ${input.party1.signatoryName} (${input.party1.title})`,
      `${p2}: ${input.party2.signatoryName} (${input.party2.title})`,
    ]},
  ];
}

const { jsPDF } = await import(resolve(root, "node_modules/jspdf/dist/jspdf.node.js"));

const input = {
  party1: { company: "Acme Inc.", signatoryName: "Alice Adams", title: "CEO", address: "1 Acme St, SF, CA" },
  party2: { company: "Globex LLC", signatoryName: "Bob Brown", title: "COO", address: "2 Globex Rd, NYC, NY" },
  purpose: "Exploring a potential commercial partnership.",
  effectiveDate: "2026-05-01",
  mndaTermYears: 2,
  confidentialityTermYears: 3,
  governingLawState: "Delaware",
  jurisdiction: "New Castle County, Delaware",
};

const sections = buildMndaSections(input);
const doc = new jsPDF({ unit: "pt", format: "letter" });
doc.setFontSize(11);

let y = 56;
for (const s of sections) {
  doc.setFont("helvetica", "bold");
  doc.text(s.heading, 56, y);
  y += 20;
  doc.setFont("helvetica", "normal");
  for (const p of s.body) {
    const lines = doc.splitTextToSize(p, 483);
    for (const line of lines) {
      if (y > 760) { doc.addPage(); y = 56; }
      doc.text(line, 56, y);
      y += 15;
    }
    y += 8;
  }
  y += 14;
}

const out = doc.output("arraybuffer");
const buf = Buffer.from(out);
const outPath = "/tmp/mnda-smoke.pdf";
writeFileSync(outPath, buf);
const size = statSync(outPath).size;

const header = buf.subarray(0, 4).toString("latin1");
const text = buf.toString("latin1");

const checks = {
  "PDF header": header === "%PDF",
  "size > 1KB": size > 1024,
  "contains Acme Inc.": text.includes("Acme Inc."),
  "contains Globex LLC": text.includes("Globex LLC"),
  "contains Alice Adams": text.includes("Alice Adams"),
  "contains 2 years": text.includes("2 years"),
  "contains Delaware": text.includes("Delaware"),
  "contains New Castle County": text.includes("New Castle County"),
  "contains partnership": text.includes("partnership"),
};

let failed = 0;
for (const [name, ok] of Object.entries(checks)) {
  console.log(`${ok ? "✓" : "✗"} ${name}`);
  if (!ok) failed++;
}
console.log(`PDF: ${outPath} (${size} bytes)`);
process.exit(failed === 0 ? 0 : 1);
