import { jsPDF } from "jspdf";
import type { MndaSection } from "./mnda-template";

const PAGE_MARGIN = 56;
const BODY_FONT_SIZE = 11;
const HEADING_FONT_SIZE = 13;
const TITLE_FONT_SIZE = 16;
const LINE_HEIGHT = 15;
const PARA_SPACING = 8;
const SECTION_SPACING = 14;

export function generateMndaPdf(sections: MndaSection[]): jsPDF {
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const contentWidth = pageWidth - PAGE_MARGIN * 2;
  const bottomLimit = pageHeight - PAGE_MARGIN;

  let cursorY = PAGE_MARGIN;

  const advance = (delta: number) => {
    cursorY += delta;
    if (cursorY > bottomLimit) {
      doc.addPage();
      cursorY = PAGE_MARGIN;
    }
  };

  const writeLines = (lines: string[], fontSize: number) => {
    doc.setFontSize(fontSize);
    for (const line of lines) {
      if (cursorY + LINE_HEIGHT > bottomLimit) {
        doc.addPage();
        cursorY = PAGE_MARGIN;
      }
      doc.text(line, PAGE_MARGIN, cursorY);
      cursorY += LINE_HEIGHT;
    }
  };

  sections.forEach((section, index) => {
    const isTitle = index === 0;
    // Orphan control: if fewer than ~3 lines remain, push the heading to
    // the next page so it doesn't get stranded above a page break.
    if (cursorY + LINE_HEIGHT * 3 > bottomLimit) {
      doc.addPage();
      cursorY = PAGE_MARGIN;
    }
    doc.setFont("helvetica", "bold");
    const headingSize = isTitle ? TITLE_FONT_SIZE : HEADING_FONT_SIZE;
    const headingLines = doc.splitTextToSize(section.heading, contentWidth);
    writeLines(headingLines, headingSize);
    advance(PARA_SPACING);

    doc.setFont("helvetica", "normal");
    section.body.forEach((paragraph, pIdx) => {
      const lines = doc.splitTextToSize(paragraph, contentWidth);
      writeLines(lines, BODY_FONT_SIZE);
      if (pIdx < section.body.length - 1) advance(PARA_SPACING);
    });

    advance(SECTION_SPACING);
  });

  return doc;
}

export function downloadMndaPdf(sections: MndaSection[], filename: string) {
  const doc = generateMndaPdf(sections);
  doc.save(filename);
}
