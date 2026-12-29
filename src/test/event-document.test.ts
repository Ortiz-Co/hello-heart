import { describe, expect, it } from "vitest";
import { eventDocumentType, EVENT_DOCUMENT_MAX_BYTES } from "../lib/event-document";
describe("event document uploads", () => {
  it("accepts documents up to 10 MB", () => {
    expect(eventDocumentType("kit.PDF", EVENT_DOCUMENT_MAX_BYTES)).toBe("application/pdf");
    expect(() => eventDocumentType("kit.pdf", EVENT_DOCUMENT_MAX_BYTES + 1)).toThrow();
    expect(() => eventDocumentType("kit.pdf", 0)).toThrow();
  });
  it("rejects executable and web page uploads", () => {
    for (const name of ["script.exe", "page.html", "kit.pdf.html", "script.svg"]) expect(() => eventDocumentType(name, 100)).toThrow();
    expect(eventDocumentType("kit.docx", 100)).toContain("wordprocessingml");
  });
});