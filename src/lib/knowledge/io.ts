import { buildNoteMarkdownWithSections, createBlankNote } from "./knowledge-service";
import { DEFAULT_ENABLED_SECTIONS, type KnowledgeNote, type NoteFolder, type NoteSectionKey } from "./types";

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "note";
}

function parseFrontmatter(content: string): {
  title?: string;
  tags: string[];
  questionId?: string;
  topicId?: string;
  body: string;
} {
  const normalized = content.replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) {
    return { tags: [], body: normalized };
  }
  const endIdx = normalized.indexOf("\n---", 4);
  if (endIdx === -1) return { tags: [], body: normalized };
  const rawMeta = normalized.slice(4, endIdx);
  const body = normalized.slice(endIdx + 4).replace(/^\n+/, "");

  let title: string | undefined;
  let questionId: string | undefined;
  let topicId: string | undefined;
  let tags: string[] = [];

  for (const line of rawMeta.split("\n")) {
    const colon = line.indexOf(":");
    if (colon === -1) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const val = line.slice(colon + 1).trim();
    if (key === "title") title = val.replace(/^["']|["']$/g, "");
    else if (key === "questionid") questionId = val;
    else if (key === "topicid") topicId = val;
    else if (key === "tags") {
      const cleaned = val.replace(/^\[|\]$/g, "");
      tags = cleaned
        .split(",")
        .map((t) => t.trim().replace(/^["']|["']$/g, ""))
        .filter(Boolean);
    }
  }
  return { title, tags, questionId, topicId, body };
}

export function importMarkdownFile(
  filename: string,
  content: string,
  id: string,
  nowIso: string = new Date().toISOString(),
  folderId: string | null = null,
): KnowledgeNote {
  const parsed = parseFrontmatter(content);
  const fallbackTitle = filename.replace(/\.(md|markdown|txt)$/i, "").replace(/[-_]+/g, " ").trim();
  const headingMatch = /^#\s+(.+)$/m.exec(parsed.body);
  const title = parsed.title || headingMatch?.[1]?.trim() || fallbackTitle || "Imported note";

  const sections: Partial<Record<NoteSectionKey, string>> = {};
  const enabledSections: NoteSectionKey[] = [...DEFAULT_ENABLED_SECTIONS];
  const javaMatch = /```java\n([\s\S]*?)```/i.exec(parsed.body);
  if (javaMatch) {
    sections.java = javaMatch[1].trim();
    if (!enabledSections.includes("java")) enabledSections.push("java");
  }

  return createBlankNote({
    id,
    title,
    tags: parsed.tags,
    questionId: parsed.questionId,
    topicId: parsed.topicId,
    folderId,
    markdown: parsed.body.trim(),
    enabledSections,
    sections,
    nowIso,
  });
}

export function importJavaFile(
  filename: string,
  content: string,
  id: string,
  nowIso: string = new Date().toISOString(),
  folderId: string | null = null,
): KnowledgeNote {
  const className =
    /\bclass\s+([A-Za-z0-9_]+)/.exec(content)?.[1] ??
    filename.replace(/\.java$/i, "").trim();
  const enabledSections: NoteSectionKey[] = [...DEFAULT_ENABLED_SECTIONS];
  if (!enabledSections.includes("java")) enabledSections.push("java");

  return createBlankNote({
    id,
    title: className || "Java snippet",
    tags: ["java"],
    folderId,
    markdown: `Imported from \`${filename}\`.`,
    enabledSections,
    sections: { java: content.replace(/\r\n/g, "\n").trim() },
    nowIso,
  });
}

export function exportNoteAsMarkdown(note: KnowledgeNote): { filename: string; content: string } {
  return {
    filename: `${slugify(note.title)}.md`,
    content: buildNoteMarkdownWithSections(note),
  };
}

export function exportJavaSnippet(
  note: KnowledgeNote,
  approachId?: string,
): { filename: string; content: string } {
  const approach = approachId
    ? note.approaches.find((a) => a.id === approachId)
    : note.approaches.find((a) => a.id === note.preferredApproachId || a.preferred);
  const code = approach?.code?.trim() || note.sections.java?.trim() || "";
  const safeName = note.title.replace(/[^A-Za-z0-9]+/g, "") || "Solution";
  return {
    filename: `${safeName}.java`,
    content: code,
  };
}

function folderPath(folderId: string | null | undefined, folderById: ReadonlyMap<string, NoteFolder>): string {
  const segments: string[] = [];
  let cursor = folderId ?? null;
  const visited = new Set<string>();
  while (cursor && !visited.has(cursor)) {
    visited.add(cursor);
    const folder = folderById.get(cursor);
    if (!folder) break;
    segments.unshift(folder.name.replace(/[<>:"/\\|?*]+/g, "-").trim() || "Folder");
    cursor = folder.parentId ?? null;
  }
  return segments.join("/");
}

function relativePath(fromPath: string, toPath: string): string {
  const fromParts = fromPath.split("/").slice(0, -1);
  const toParts = toPath.split("/");
  let common = 0;
  while (
    common < fromParts.length &&
    common < toParts.length - 1 &&
    fromParts[common] === toParts[common]
  ) {
    common += 1;
  }
  const ups = Array(fromParts.length - common).fill("..");
  const rest = toParts.slice(common);
  return [...ups, ...rest].join("/");
}

// Pure-TS CRC32 for standards-compliant ZIP export with zero dependencies.
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export interface ZipEntryInput {
  name: string;
  content: string;
}

export function createZipArchive(entries: readonly ZipEntryInput[]): Uint8Array {
  const encoder = new TextEncoder();
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const dataBytes = encoder.encode(entry.content);
    const crc = crc32(dataBytes);

    const local = new Uint8Array(30 + nameBytes.length + dataBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // UTF-8
    lv.setUint16(8, 0, true); // Stored (no compression)
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    local.set(nameBytes, 30);
    local.set(dataBytes, 30 + nameBytes.length);
    localParts.push(local);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centralParts.push(central);

    offset += local.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const out = new Uint8Array(totalSize);
  let pos = 0;
  for (const p of localParts) {
    out.set(p, pos);
    pos += p.length;
  }
  for (const p of centralParts) {
    out.set(p, pos);
    pos += p.length;
  }
  out.set(eocd, pos);
  return out;
}

export function readZipEntries(bytes: Uint8Array): ZipEntryInput[] {
  const decoder = new TextDecoder();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const entries: ZipEntryInput[] = [];
  let pos = 0;
  while (pos + 30 <= bytes.length && view.getUint32(pos, true) === 0x04034b50) {
    const dataLen = view.getUint32(pos + 18, true);
    const nameLen = view.getUint16(pos + 26, true);
    const extraLen = view.getUint16(pos + 28, true);
    const name = decoder.decode(bytes.subarray(pos + 30, pos + 30 + nameLen));
    const start = pos + 30 + nameLen + extraLen;
    const content = decoder.decode(bytes.subarray(start, start + dataLen));
    entries.push({ name, content });
    pos = start + dataLen;
  }
  return entries;
}

export function exportKnowledgeZip(
  notes: readonly KnowledgeNote[],
  folders: readonly NoteFolder[],
): Uint8Array {
  const folderById = new Map(folders.map((f) => [f.id, f]));
  const usedPaths = new Set<string>();
  const pathByNoteId = new Map<string, string>();
  const aliasToPath = new Map<string, string>();

  for (const note of notes) {
    const dir = folderPath(note.folderId, folderById);
    const base = slugify(note.title);
    let candidate = dir ? `${dir}/${base}.md` : `${base}.md`;
    let suffix = 2;
    while (usedPaths.has(candidate.toLowerCase())) {
      candidate = dir ? `${dir}/${base}-${suffix}.md` : `${base}-${suffix}.md`;
      suffix += 1;
    }
    usedPaths.add(candidate.toLowerCase());
    pathByNoteId.set(note.id, candidate);
    aliasToPath.set(note.id.toLowerCase(), candidate);
    aliasToPath.set(note.title.trim().toLowerCase(), candidate);
    if (note.questionId) aliasToPath.set(note.questionId.toLowerCase(), candidate);
    if (note.scope === "topic" && note.topicId) aliasToPath.set(note.topicId.toLowerCase(), candidate);
  }

  const entries: ZipEntryInput[] = notes.map((note) => {
    const currentPath = pathByNoteId.get(note.id)!;
    const raw = buildNoteMarkdownWithSections(note);
    const resolved = raw.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (full, target, label) => {
      const targetPath = aliasToPath.get(String(target).trim().toLowerCase());
      if (!targetPath) return full;
      const rel = relativePath(currentPath, targetPath);
      return `[${(label ? String(label).trim() : String(target).trim())}](${rel})`;
    });
    return { name: currentPath, content: resolved };
  });

  return createZipArchive(entries);
}

export function triggerDownload(filename: string, content: string | Uint8Array, mimeType: string) {
  const blobPart: BlobPart =
    typeof content === "string"
      ? content
      : new Uint8Array(content.buffer.slice(content.byteOffset, content.byteOffset + content.byteLength)) as unknown as BlobPart;
  const blob = new Blob([blobPart], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
