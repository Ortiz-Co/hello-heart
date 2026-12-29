export type AdditionalLaborChoice = "" | "yes" | "no";

export function isAdditionalLaborComplete(choice: AdditionalLaborChoice, comment: string): boolean {
  if (choice === "no") return true;
  if (choice === "yes") return comment.trim().length > 0;
  return false;
}

export function additionalLaborNotes(requested: boolean, comment: string, notes: string): string {
  if (!requested) return notes;
  const details = comment.trim();
  return [notes, `Additional labor requested${details ? `\n${details}` : ""}`].filter(Boolean).join("\n\n");
}