import { describe, expect, it } from "vitest";
import { additionalLaborNotes, isAdditionalLaborComplete } from "@/lib/additional-labor";

describe("additional labor requests", () => {
  it("requires choosing an option and entering comments when additional labor is needed", () => {
    expect(isAdditionalLaborComplete("", "")).toBe(false);
    expect(isAdditionalLaborComplete("no", "")).toBe(true);
    expect(isAdditionalLaborComplete("yes", "   ")).toBe(false);
    expect(isAdditionalLaborComplete("yes", "Two people for setup")).toBe(true);
  });

  it("keeps the request and comment with the order notes when selected", () => {
    expect(additionalLaborNotes(true, "  Two people for booth setup  ", "Notes\nContact Sam"))
      .toBe("Notes\nContact Sam\n\nAdditional labor requested\nTwo people for booth setup");
  });

  it("excludes labor comments when the option is not selected", () => {
    expect(additionalLaborNotes(false, "Two people for booth setup", "Notes\nContact Sam"))
      .toBe("Notes\nContact Sam");
  });

  it("keeps a selected request even without a comment", () => {
    expect(additionalLaborNotes(true, "", "")).toBe("Additional labor requested");
  });
});