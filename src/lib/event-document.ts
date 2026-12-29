export const EVENT_DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;
export const EVENT_DOCUMENT_ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.csv";
const documentTypes: Record<string, string> = {
  pdf: "application/pdf", doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  txt: "text/plain", csv: "text/csv",
};
export function eventDocumentType(name: string, size: number): string {
  const type = documentTypes[name.split(".").pop()?.toLowerCase() ?? ""];
  if (!type) throw new Error("Choose a PDF, Word, Excel, PowerPoint, text or CSV document.");
  if (size <= 0 || size > EVENT_DOCUMENT_MAX_BYTES) throw new Error("Choose a non-empty document of 10 MB or less.");
  return type;
}