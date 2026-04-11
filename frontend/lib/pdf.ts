import { jsPDF } from "jspdf";
import type { Section } from "./api";

const MARGIN_X = 64;
const MARGIN_TOP = 64;
const MARGIN_BOTTOM = 72;

const TITLE_SIZE = 26;
const HEADING_SIZE = 12;
const BODY_SIZE = 11;
const BODY_LEADING = 16;
const PARA_GAP = 6;
const SECTION_GAP = 18;

const ATTR_LABEL_SIZE = 8;
const ATTR_BODY_SIZE = 9;
const ATTR_LEADING = 12;

const WORDMARK_SIZE = 8;
const FOOTER_SIZE = 8;

type Rgb = [number, number, number];
const INK_900: Rgb = [14, 21, 36];
const INK_700: Rgb = [42, 51, 80];
const INK_400: Rgb = [107, 112, 130];
const INK_200: Rgb = [194, 198, 211];
const BRASS_600: Rgb = [184, 137, 46];

type SerifOrSans = "helvetica" | "times";
type FontStyle = "normal" | "bold" | "italic";

export function generateDocumentPdf(sections: Section[]): jsPDF {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - MARGIN_X * 2;
  const bottomLimit = pageHeight - MARGIN_BOTTOM;

  let cursorY = MARGIN_TOP;

  const ensureSpace = (needed: number): void => {
    if (cursorY + needed > bottomLimit) {
      doc.addPage();
      cursorY = MARGIN_TOP;
    }
  };

  const setTextRgb = (rgb: Rgb): void => {
    doc.setTextColor(rgb[0], rgb[1], rgb[2]);
  };

  const setDrawRgb = (rgb: Rgb): void => {
    doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
  };

  const writeParagraph = (
    paragraph: string,
    size: number,
    leading: number,
    font: SerifOrSans,
    style: FontStyle,
    color: Rgb,
  ): void => {
    doc.setFont(font, style);
    doc.setFontSize(size);
    setTextRgb(color);
    const lines: string[] = doc.splitTextToSize(paragraph, contentWidth);
    for (const line of lines) {
      ensureSpace(leading);
      doc.text(line, MARGIN_X, cursorY);
      cursorY += leading;
    }
  };

  const writeBody = (
    section: Section,
    size: number,
    leading: number,
    font: SerifOrSans,
    style: FontStyle,
    color: Rgb,
  ): void => {
    section.body.forEach((paragraph, pIdx) => {
      writeParagraph(paragraph, size, leading, font, style, color);
      if (pIdx < section.body.length - 1) cursorY += PARA_GAP;
    });
  };

  const titleSection = sections[0];
  if (!titleSection) {
    return doc;
  }

  // Wordmark
  doc.setFont("helvetica", "bold");
  doc.setFontSize(WORDMARK_SIZE);
  setTextRgb(BRASS_600);
  doc.text("LEXDRAFT", MARGIN_X, cursorY);
  cursorY += 28;

  // Title
  doc.setFont("times", "bold");
  doc.setFontSize(TITLE_SIZE);
  setTextRgb(INK_900);
  const titleLines: string[] = doc.splitTextToSize(titleSection.heading, contentWidth);
  for (const line of titleLines) {
    ensureSpace(TITLE_SIZE + 4);
    doc.text(line, MARGIN_X, cursorY);
    cursorY += TITLE_SIZE + 2;
  }
  cursorY += 14;

  // Brass rule under title
  setDrawRgb(BRASS_600);
  doc.setLineWidth(1);
  doc.line(MARGIN_X, cursorY, MARGIN_X + contentWidth, cursorY);
  cursorY += 22;

  // Title body
  writeBody(titleSection, BODY_SIZE, BODY_LEADING, "helvetica", "normal", INK_700);
  cursorY += SECTION_GAP;

  for (let i = 1; i < sections.length; i++) {
    const section = sections[i];
    const isAttribution = section.heading.trim().toLowerCase() === "attribution";
    const isLast = i === sections.length - 1;

    if (isAttribution && isLast) {
      cursorY += 6;
      ensureSpace(40);
      setDrawRgb(INK_200);
      doc.setLineWidth(0.5);
      doc.line(MARGIN_X, cursorY, MARGIN_X + contentWidth, cursorY);
      cursorY += 16;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(ATTR_LABEL_SIZE);
      setTextRgb(BRASS_600);
      doc.text("ATTRIBUTION", MARGIN_X, cursorY);
      cursorY += 12;
      writeBody(section, ATTR_BODY_SIZE, ATTR_LEADING, "helvetica", "italic", INK_400);
      continue;
    }

    ensureSpace(HEADING_SIZE + 8 + BODY_LEADING * 2);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(HEADING_SIZE);
    setTextRgb(INK_900);
    doc.text(section.heading, MARGIN_X, cursorY);
    cursorY += HEADING_SIZE + 8;

    writeBody(section, BODY_SIZE, BODY_LEADING, "helvetica", "normal", INK_700);
    cursorY += SECTION_GAP;
  }

  // Footer on every page
  const docLabel = titleSection.heading;
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    const ruleY = pageHeight - MARGIN_BOTTOM + 36;
    const textY = ruleY + 14;
    setDrawRgb(INK_200);
    doc.setLineWidth(0.5);
    doc.line(MARGIN_X, ruleY, MARGIN_X + contentWidth, ruleY);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(FOOTER_SIZE);
    setTextRgb(INK_400);
    doc.text(`LexDraft  ·  ${docLabel}`, MARGIN_X, textY);
    const pageLabel = `Page ${p} of ${totalPages}`;
    const labelWidth = doc.getTextWidth(pageLabel);
    doc.text(pageLabel, MARGIN_X + contentWidth - labelWidth, textY);
  }

  return doc;
}

export function downloadDocumentPdf(sections: Section[], filename: string) {
  const doc = generateDocumentPdf(sections);
  doc.save(filename);
}
