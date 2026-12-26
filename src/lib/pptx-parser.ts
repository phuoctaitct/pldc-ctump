import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";
import type { SlideData } from "./types";

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: true,
  trimValues: true,
});

function collectStrings(node: unknown, out: string[]) {
  if (node === null || node === undefined) return;
  if (typeof node === "string" || typeof node === "number") {
    const s = String(node).trim();
    if (s) out.push(s);
    return;
  }
  if (Array.isArray(node)) {
    for (const item of node) collectStrings(item, out);
    return;
  }
  if (typeof node === "object") {
    const obj = node as Record<string, unknown>;
    if ("t" in obj) {
      collectStrings(obj.t, out);
      return;
    }
    for (const [key, val] of Object.entries(obj)) {
      if (key.startsWith("@_")) continue;
      collectStrings(val, out);
    }
  }
}

function extractParagraphsFromTxBody(txBody: unknown): string[] {
  if (!txBody || typeof txBody !== "object") return [];
  const obj = txBody as Record<string, unknown>;
  const pNodes = obj.p ? (Array.isArray(obj.p) ? obj.p : [obj.p]) : [];
  const lines: string[] = [];
  for (const p of pNodes) {
    const chunks: string[] = [];
    collectStrings(p, chunks);
    const joined = chunks.join(" ").replace(/\s+/g, " ").trim();
    if (joined) lines.push(joined);
  }
  return lines;
}

function extractShapesText(node: unknown, titles: string[], bullets: string[]) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const item of node) extractShapesText(item, titles, bullets);
    return;
  }
  const obj = node as Record<string, unknown>;

  // Standard PPTX shape (<p:sp>)
  if ("sp" in obj) {
    const shapes = Array.isArray(obj.sp) ? obj.sp : [obj.sp];
    for (const sp of shapes) {
      if (!sp || typeof sp !== "object") continue;
      const spObj = sp as Record<string, unknown>;
      const nvSpPr = spObj.nvSpPr as Record<string, unknown> | undefined;
      const nvPr = nvSpPr?.nvPr as Record<string, unknown> | undefined;
      const ph = nvPr?.ph as Record<string, unknown> | undefined;
      const phType = String(ph?.["@_type"] || "").toLowerCase();
      const lines = extractParagraphsFromTxBody(spObj.txBody);
      if (lines.length === 0) continue;

      if (phType === "title" || phType === "ctrtitle" || phType === "subtitle") {
        if (phType === "subtitle") {
          bullets.push(...lines);
        } else {
          titles.push(...lines);
        }
      } else {
        bullets.push(...lines);
      }
    }
  }

  // Group shapes (<p:grpSp>)
  if ("grpSp" in obj) {
    extractShapesText(obj.grpSp, titles, bullets);
  }

  // Tables inside graphicFrame (<p:graphicFrame>)
  if ("graphicFrame" in obj) {
    const frames = Array.isArray(obj.graphicFrame)
      ? obj.graphicFrame
      : [obj.graphicFrame];
    for (const frame of frames) {
      const tableTexts: string[] = [];
      collectStrings(frame, tableTexts);
      if (tableTexts.length > 0) {
        bullets.push(tableTexts.join(" · "));
      }
    }
  }
}

/**
 * Parse a real .pptx buffer (Office Open XML) into clean SlideData[] for interactive web viewing.
 */
export async function parsePptxBuffer(buffer: Uint8Array, fallbackTitle: string): Promise<SlideData[]> {
  const zip = await JSZip.loadAsync(buffer);
  const slideEntries = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const numA = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] || "0", 10);
      const numB = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] || "0", 10);
      return numA - numB;
    });

  if (slideEntries.length === 0) {
    throw new Error("Không tìm thấy slide hợp lệ trong tệp PPTX.");
  }

  const slides: SlideData[] = [];

  for (let i = 0; i < slideEntries.length; i++) {
    const entryPath = slideEntries[i];
    const slideNum = i + 1;
    const xmlStr = await zip.files[entryPath].async("string");
    const parsed = xmlParser.parse(xmlStr) as Record<string, unknown>;
    const sld = parsed.sld as Record<string, unknown> | undefined;
    const cSld = sld?.cSld as Record<string, unknown> | undefined;
    const spTree = cSld?.spTree;

    const titles: string[] = [];
    const bullets: string[] = [];
    extractShapesText(spTree, titles, bullets);

    // Optional speaker notes
    let notes = "";
    const notePath = `ppt/notesSlides/notesSlide${slideNum}.xml`;
    if (zip.files[notePath]) {
      try {
        const noteXml = await zip.files[notePath].async("string");
        const noteParsed = xmlParser.parse(noteXml);
        const noteChunks: string[] = [];
        collectStrings(noteParsed, noteChunks);
        notes = noteChunks
          .filter((t) => !/^\d+$/.test(t))
          .join(" ")
          .trim();
      } catch {
        notes = "";
      }
    }

    // Optional embedded images referenced in slide rels (up to 2 small images per slide to keep payload fast)
    const images: string[] = [];
    const relPath = `ppt/slides/_rels/slide${slideNum}.xml.rels`;
    if (zip.files[relPath]) {
      try {
        const relXml = await zip.files[relPath].async("string");
        const relParsed = xmlParser.parse(relXml) as Record<string, unknown>;
        const relsNode = relParsed.Relationships as Record<string, unknown> | undefined;
        const relList = relsNode?.Relationship
          ? Array.isArray(relsNode.Relationship)
            ? relsNode.Relationship
            : [relsNode.Relationship]
          : [];

        for (const rel of relList) {
          if (images.length >= 2) break;
          const rObj = rel as Record<string, unknown>;
          const target = String(rObj["@_Target"] || "");
          if (!/\.(png|jpe?g|webp|gif)$/i.test(target)) continue;
          const normalized = target.replace(/^\.\.\//, "ppt/");
          const mediaFile = zip.files[normalized];
          if (!mediaFile) continue;
          const imgBuf = await mediaFile.async("uint8array");
          if (imgBuf.length > 450_000) continue; // skip huge raw images to protect DB size
          const ext = normalized.split(".").pop()?.toLowerCase() || "png";
          const mime = ext === "jpg" || ext === "jpeg" ? "image/jpeg" : `image/${ext}`;
          images.push(`data:${mime};base64,${await mediaFile.async("base64")}`);
        }
      } catch {
        // ignore broken rels
      }
    }

    const title =
      titles[0] ||
      bullets.shift() ||
      `${fallbackTitle} — Slide ${slideNum}`;

    slides.push({
      index: slideNum,
      title,
      bullets: bullets.length > 0 ? bullets : ["(Nội dung trình chiếu trực quan trên slide)"],
      notes: notes || undefined,
      images: images.length > 0 ? images : undefined,
    });
  }

  return slides;
}
