// Reads the database export that Lovable makes: a Postgres "custom format" backup, usually inside a zip.
import { inflateRawSync, inflateSync, zstdDecompressSync } from "node:zlib";

export type BackupRow = Record<string, string | null>;

const NOT_READABLE = "That file isn't a Lovable database export.";

function unzipFirst(file: Buffer): Buffer {
  if (file.readUInt32LE(0) !== 0x04034b50) return file;
  // Sizes come from the zip's index at the end, because the first header may leave them out.
  const end = file.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  if (end < 0) throw new Error(NOT_READABLE);
  const entry = file.readUInt32LE(end + 16);
  const method = file.readUInt16LE(entry + 10);
  const size = file.readUInt32LE(entry + 20);
  const local = file.readUInt32LE(entry + 42);
  const start = local + 30 + file.readUInt16LE(local + 26) + file.readUInt16LE(local + 28);
  const body = file.subarray(start, start + size);
  return method === 0 ? body : inflateRawSync(body);
}

const ESCAPES: Record<string, string> = { b: "\b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v" };
const field = (raw: string) => (raw === "\\N" ? null : raw.replace(/\\(.)/g, (_, c: string) => ESCAPES[c] ?? c));

/** Every row of every table in the public schema, as text. */
export function readLovableBackup(file: Buffer): Map<string, BackupRow[]> {
  if (file.length < 100) throw new Error(NOT_READABLE);
  const b = unzipFirst(file);
  const [major = 0, minor = 0, , intSize = 0, offsetSize = 0, format = 0] = b.subarray(5, 11);
  if (b.toString("latin1", 0, 5) !== "PGDMP" || major !== 1 || minor < 15 || minor > 16 || format !== 1) {
    throw new Error(NOT_READABLE);
  }
  let at = 11;
  const byte = () => b.readUInt8(at++);
  const int = () => {
    const negative = byte() === 1;
    const value = b.readUIntLE(at, intSize);
    at += intSize;
    return negative ? -value : value;
  };
  const bytes = (length: number) => b.subarray(at, (at += length));
  const text = () => {
    const length = int();
    return length < 0 ? null : bytes(length).toString("utf8");
  };

  const compression = byte();
  for (let i = 0; i < 7; i++) int(); // when it was made
  for (let i = 0; i < 3; i++) text(); // database name and versions
  const entries = new Map<number, { name: string; copy: string; schema: string }>();
  for (let left = int(); left > 0; left--) {
    const id = int();
    int();
    text();
    text();
    const name = text() ?? "";
    text();
    int();
    text();
    text();
    const copy = text() ?? "";
    const schema = text() ?? "";
    text();
    text();
    if (minor >= 16) int();
    text();
    text();
    while (text() !== null); // what it depends on
    at += 1 + offsetSize;
    entries.set(id, { name, copy, schema });
  }

  const tables = new Map<string, BackupRow[]>();
  while (at < b.length) {
    const type = byte();
    const entry = entries.get(int());
    if (type !== 1 || !entry) throw new Error("This export has something the import can't read.");
    const parts: Buffer[] = [];
    for (let length = int(); length > 0; length = int()) parts.push(bytes(length));
    if (entry.schema !== "public" || !entry.copy) continue;
    const packed = Buffer.concat(parts);
    const data =
      compression === 0 || packed.length === 0
        ? packed
        : compression === 1
          ? inflateSync(packed)
          : zstdDecompressSync(packed);
    const columns = (/\((.*?)\)/.exec(entry.copy)?.[1] ?? "").split(",").map((c) => c.trim().replaceAll('"', ""));
    tables.set(
      entry.name,
      data
        .toString("utf8")
        .split("\n")
        .filter((line) => line && line !== "\\.")
        .map((line) => {
          const values = line.split("\t");
          return Object.fromEntries(columns.map((c, i) => [c, field(values[i] ?? "\\N")]));
        }),
    );
  }
  return tables;
}
