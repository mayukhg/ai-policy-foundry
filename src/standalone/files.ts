/**
 * Browser-only file helpers for the standalone build:
 *  - text extraction from PDF / DOCX (no server, no external libs)
 *  - minimal PDF and DOCX writers for policy export
 */

const latin1 = (bytes: Uint8Array) => {
  let s = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    s += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return s;
};

async function inflate(data: Uint8Array, format: "deflate" | "deflate-raw"): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === "undefined") return null;
  try {
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream(format));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  } catch {
    return null;
  }
}

/* ------------------------------ PDF reading ------------------------------ */

function decodePdfString(raw: string): string {
  return raw
    .replace(/\\([nrtbf()\\]|[0-7]{1,3})/g, (_m, c: string) => {
      switch (c) {
        case "n": return "\n";
        case "r": return "";
        case "t": return "\t";
        case "b": case "f": return "";
        case "(": return "(";
        case ")": return ")";
        case "\\": return "\\";
        default: return String.fromCharCode(parseInt(c, 8));
      }
    });
}

function textFromContentStream(content: string): string {
  const out: string[] = [];
  const re = /\((?:\\.|[^\\)])*\)\s*(?:Tj|'|")|\[((?:\\.|[^\]])*)\]\s*TJ|(T\*|Td|TD|ET|Tm)\b/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(content))) {
    if (m[2]) {
      if (out.length && !out[out.length - 1].endsWith("\n")) out.push("\n");
      continue;
    }
    if (m[1] !== undefined) {
      const parts = m[1].match(/\((?:\\.|[^\\)])*\)|-?\d+(?:\.\d+)?/g) || [];
      for (const p of parts) {
        if (p.startsWith("(")) out.push(decodePdfString(p.slice(1, -1)));
        else if (parseFloat(p) < -200) out.push(" ");
      }
    } else {
      const s = m[0].replace(/\s*(Tj|'|")$/, "");
      out.push(decodePdfString(s.slice(1, -1)));
    }
  }
  return out.join("");
}

function ascii85(input: Uint8Array): Uint8Array {
  const src = latin1(input).replace(/\s+/g, "").replace(/^<~/, "").replace(/~>.*$/, "");
  const out: number[] = [];
  let group: number[] = [];
  for (const ch of src) {
    if (ch === "z" && group.length === 0) { out.push(0, 0, 0, 0); continue; }
    group.push(ch.charCodeAt(0) - 33);
    if (group.length === 5) {
      const n = group.reduce((a, d) => a * 85 + d, 0);
      out.push((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
      group = [];
    }
  }
  if (group.length) {
    const len = group.length;
    while (group.length < 5) group.push(84);
    const n = group.reduce((a, d) => a * 85 + d, 0);
    out.push(...[(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].slice(0, len - 1));
  }
  return new Uint8Array(out);
}

export async function extractPdfText(bytes: Uint8Array): Promise<{ text: string; pageCount: number }> {
  const src = latin1(bytes);
  const pageCount = Math.max(1, (src.match(/\/Type\s*\/Page(?!s)/g) || []).length);
  const chunks: string[] = [];
  const re = /<<((?:(?!>>\s*stream)[\s\S])*)>>\s*stream\r?\n/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const dict = m[1];
    const start = m.index + m[0].length;
    const end = src.indexOf("endstream", start);
    if (end < 0) break;
    re.lastIndex = end;
    if (/\/Subtype\s*\/Image|\/Type\s*\/XObject|\/Length1|\/FontFile/.test(dict)) continue;
    const body = bytes.subarray(start, end);
    let content: string | null = null;
    const filters = (dict.match(/\/Filter\s*(\[[^\]]*\]|\/\w+)/)?.[1].match(/\/\w+/g) || []).map((f) => f.slice(1));
    let data: Uint8Array | null = body;
    for (const f of filters) {
      if (!data) break;
      if (f === "ASCII85Decode" || f === "A85") data = ascii85(data);
      else if (f === "FlateDecode" || f === "Fl") data = await inflate(data, "deflate");
      else data = null;
    }
    if (data) content = latin1(data);
    if (content && /\b(Tj|TJ)\b/.test(content)) {
      chunks.push(textFromContentStream(content));
    }
  }
  return { text: chunks.join("\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n"), pageCount };
}

/* ------------------------------ ZIP / DOCX ------------------------------- */

interface ZipEntry { name: string; method: number; compSize: number; offset: number }

function readZipEntries(bytes: Uint8Array): ZipEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("Not a valid DOCX (zip) file");
  const count = view.getUint16(eocd + 10, true);
  let p = view.getUint32(eocd + 16, true);
  const entries: ZipEntry[] = [];
  const dec = new TextDecoder();
  for (let i = 0; i < count; i++) {
    if (view.getUint32(p, true) !== 0x02014b50) break;
    const method = view.getUint16(p + 10, true);
    const compSize = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const offset = view.getUint32(p + 42, true);
    const name = dec.decode(bytes.subarray(p + 46, p + 46 + nameLen));
    entries.push({ name, method, compSize, offset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

async function readZipFile(bytes: Uint8Array, entry: ZipEntry): Promise<Uint8Array | null> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const nameLen = view.getUint16(entry.offset + 26, true);
  const extraLen = view.getUint16(entry.offset + 28, true);
  const start = entry.offset + 30 + nameLen + extraLen;
  const data = bytes.subarray(start, start + entry.compSize);
  if (entry.method === 0) return data;
  if (entry.method === 8) return inflate(data, "deflate-raw");
  return null;
}

export async function extractDocxText(bytes: Uint8Array): Promise<{ text: string; pageCount: number }> {
  const entries = readZipEntries(bytes);
  const doc = entries.find((e) => e.name === "word/document.xml");
  if (!doc) throw new Error("DOCX is missing word/document.xml");
  const xmlBytes = await readZipFile(bytes, doc);
  if (!xmlBytes) throw new Error("This browser cannot decompress DOCX files");
  const xml = new TextDecoder().decode(xmlBytes);
  const text = xml
    .replace(/<w:tab\/>/g, "\t")
    .replace(/<w:br[^>]*\/>/g, "\n")
    .replace(/<\/w:p>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
  const appEntry = entries.find((e) => e.name === "docProps/app.xml");
  let pageCount = 0;
  if (appEntry) {
    const app = await readZipFile(bytes, appEntry);
    const pages = app && new TextDecoder().decode(app).match(/<Pages>(\d+)<\/Pages>/);
    if (pages) pageCount = parseInt(pages[1], 10);
  }
  return { text, pageCount: pageCount || Math.max(1, Math.ceil(text.length / 3000)) };
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Minimal zip writer (stored, no compression). */
function buildZip(files: { name: string; content: string }[]): Uint8Array {
  const enc = new TextEncoder();
  const local: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  for (const f of files) {
    const name = enc.encode(f.name);
    const data = enc.encode(f.content);
    const crc = crc32(data);
    const lh = new Uint8Array(30 + name.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, name.length, true);
    lh.set(name, 30);
    local.push(lh, data);

    const ch = new Uint8Array(46 + name.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, name.length, true);
    cv.setUint32(42, offset, true);
    ch.set(name, 46);
    central.push(ch);
    offset += lh.length + data.length;
  }
  const centralSize = central.reduce((s, c) => s + c.length, 0);
  const end = new Uint8Array(22);
  const ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  const parts = [...local, ...central, end];
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let p = 0;
  for (const part of parts) { out.set(part, p); p += part.length; }
  return out;
}

export interface ExportSection { heading: string; lines: string[]; mono?: boolean }

const xmlEsc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function buildDocx(title: string, sections: ExportSection[]): Blob {
  const para = (text: string, opts: { bold?: boolean; size?: number; mono?: boolean } = {}) => {
    const rPr = [
      opts.bold ? "<w:b/>" : "",
      opts.mono ? '<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New"/>' : "",
      opts.size ? `<w:sz w:val="${opts.size}"/>` : "",
    ].join("");
    return `<w:p><w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ""}<w:t xml:space="preserve">${xmlEsc(text)}</w:t></w:r></w:p>`;
  };
  const body = [
    para(title, { bold: true, size: 36 }),
    ...sections.flatMap((s) => [
      para(s.heading, { bold: true, size: 28 }),
      ...s.lines.map((l) => para(l, { mono: s.mono, size: s.mono ? 18 : 22 })),
    ]),
  ].join("");
  const files = [
    {
      name: "[Content_Types].xml",
      content:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    },
    {
      name: "_rels/.rels",
      content:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    },
    {
      name: "word/document.xml",
      content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`,
    },
  ];
  return new Blob([buildZip(files)], {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}

/* ------------------------------- PDF writer ------------------------------ */

function wrap(line: string, width: number): string[] {
  if (line.length <= width) return [line];
  const out: string[] = [];
  let rest = line;
  while (rest.length > width) {
    let cut = rest.lastIndexOf(" ", width);
    if (cut < width * 0.5) cut = width;
    out.push(rest.slice(0, cut));
    rest = rest.slice(cut).replace(/^ /, "");
  }
  out.push(rest);
  return out;
}

export function buildPdf(title: string, sections: ExportSection[]): Blob {
  type Line = { text: string; font: "F1" | "F2" | "F3"; size: number; gap: number };
  const lines: Line[] = [{ text: title, font: "F2", size: 18, gap: 26 }];
  for (const s of sections) {
    lines.push({ text: "", font: "F1", size: 6, gap: 8 });
    lines.push({ text: s.heading, font: "F2", size: 13, gap: 18 });
    for (const l of s.lines) {
      for (const w of wrap(l.replace(/\t/g, "  "), s.mono ? 88 : 95)) {
        lines.push(s.mono ? { text: w, font: "F3", size: 9, gap: 11 } : { text: w, font: "F1", size: 10.5, gap: 14 });
      }
    }
  }
  const pages: Line[][] = [];
  let cur: Line[] = [];
  let y = 0;
  const usable = 792 - 72 * 2;
  for (const l of lines) {
    if (y + l.gap > usable && cur.length) { pages.push(cur); cur = []; y = 0; }
    cur.push(l);
    y += l.gap;
  }
  if (cur.length) pages.push(cur);

  const esc = (s: string) =>
    s.replace(/[^\x20-\x7e]/g, "?").replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const objs: string[] = [];
  const pageIds: number[] = [];
  // 1 catalog, 2 pages, 3-5 fonts, then page/content pairs
  objs[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objs[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>";
  objs[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>";
  objs[5] = "<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>";
  let id = 6;
  pages.forEach((pl, idx) => {
    let yy = 792 - 72;
    let content = "BT\n";
    for (const l of pl) {
      yy -= l.gap;
      content += `/${l.font} ${l.size} Tf 1 0 0 1 72 ${yy.toFixed(1)} Tm (${esc(l.text)}) Tj\n`;
    }
    content += `ET\nBT /F1 8 Tf 1 0 0 1 72 40 Tm (AI Policy Foundry - page ${idx + 1} of ${pages.length}) Tj ET\n`;
    const pageId = id++;
    const contentId = id++;
    objs[pageId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R >> >> /Contents ${contentId} 0 R >>`;
    objs[contentId] = `<< /Length ${content.length} >>\nstream\n${content}endstream`;
    pageIds.push(pageId);
  });
  objs[2] = `<< /Type /Pages /Kids [${pageIds.map((p) => `${p} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (let i = 1; i < objs.length; i++) {
    offsets[i] = pdf.length;
    pdf += `${i} 0 obj\n${objs[i]}\nendobj\n`;
  }
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < objs.length; i++) pdf += `${String(offsets[i]).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  const bytes = new Uint8Array(pdf.length);
  for (let i = 0; i < pdf.length; i++) bytes[i] = pdf.charCodeAt(i) & 0xff;
  return new Blob([bytes], { type: "application/pdf" });
}
