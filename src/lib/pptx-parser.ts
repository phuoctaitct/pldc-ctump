import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";
import type {
  SlideData,
  SlideElement,
  SlideLayoutData,
  SlideParagraph,
  SlideTextRun,
} from "./types";

let sequence=0;
const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: true,
  trimValues: false,
  parseTagValue: false,
  updateTag(tag:string,_path:string,attrs:Record<string,string>){
    if(['sp','pic','graphicFrame'].includes(tag))attrs['@_layer']=String(++sequence)
    return tag
  },
});

const DEFAULT_THEME_COLORS: Record<string, string> = {
  dk1: "#111827",
  tx1: "#111827",
  lt1: "#FFFFFF",
  bg1: "#FFFFFF",
  dk2: "#004389",
  tx2: "#1E293B",
  lt2: "#F1F5F9",
  bg2: "#F8FAFC",
  accent1: "#004389",
  accent2: "#C8102E",
  accent3: "#0284C7",
  accent4: "#D97706",
  accent5: "#059669",
  accent6: "#7C3AED",
  hlink: "#0B5ED7",
  folHlink: "#6D28D9",
};

function asArray<T>(val: T | T[] | undefined | null): T[] {
  if (val === undefined || val === null) return [];
  return Array.isArray(val) ? val : [val];
}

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

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) return [17, 24, 39];
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return `#${[clamp(r), clamp(g), clamp(b)].map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

function applyColorModifiers(hex: string, colorNode: Record<string, unknown>): string {
  let [r, g, b] = hexToRgb(hex);

  const tint = colorNode.tint as Record<string, unknown> | undefined;
  if (tint?.["@_val"]) {
    const f = Number(tint["@_val"]) / 100000;
    r = r * f + 255 * (1 - f);
    g = g * f + 255 * (1 - f);
    b = b * f + 255 * (1 - f);
  }
  const shade = colorNode.shade as Record<string, unknown> | undefined;
  if (shade?.["@_val"]) {
    const f = Number(shade["@_val"]) / 100000;
    r *= f;
    g *= f;
    b *= f;
  }
  const lumMod = colorNode.lumMod as Record<string, unknown> | undefined;
  const lumOff = colorNode.lumOff as Record<string, unknown> | undefined;
  if (lumMod?.["@_val"] || lumOff?.["@_val"]) {
    const mod = lumMod?.["@_val"] ? Number(lumMod["@_val"]) / 100000 : 1;
    const off = lumOff?.["@_val"] ? (Number(lumOff["@_val"]) / 100000) * 255 : 0;
    r = r * mod + off;
    g = g * mod + off;
    b = b * mod + off;
  }

  const alphaNode = colorNode.alpha as Record<string, unknown> | undefined;
  if (alphaNode?.["@_val"]) {
    const a = Math.max(0, Math.min(1, Number(alphaNode["@_val"]) / 100000));
    if (a < 0.99) {
      return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${a.toFixed(2)})`;
    }
  }
  return rgbToHex(r, g, b);
}

function resolveColor(
  node: Record<string, unknown> | undefined,
  themeColors: Record<string, string>
): string | undefined {
  if (!node || typeof node !== "object") return undefined;
  if (node.srgbClr && typeof node.srgbClr === "object") {
    const c = node.srgbClr as Record<string, unknown>;
    const val = String(c["@_val"] || "").trim();
    if (/^[0-9a-fA-F]{6}$/.test(val)) {
      return applyColorModifiers(`#${val}`, c);
    }
  }
  if (node.schemeClr && typeof node.schemeClr === "object") {
    const c = node.schemeClr as Record<string, unknown>;
    const key = String(c["@_val"] || "").trim();
    const base = themeColors[key] || DEFAULT_THEME_COLORS[key];
    if (base) return applyColorModifiers(base, c);
  }
  if (node.sysClr && typeof node.sysClr === "object") {
    const c = node.sysClr as Record<string, unknown>;
    const val = String(c["@_lastClr"] || "").trim();
    if (/^[0-9a-fA-F]{6}$/.test(val)) return `#${val}`;
  }
  return undefined;
}

function resolveFill(
  container: Record<string, unknown> | undefined,
  themeColors: Record<string, string>
): string | undefined {
  if (!container || typeof container !== "object") return undefined;
  if ("noFill" in container) return undefined;
  if (container.solidFill && typeof container.solidFill === "object") {
    return resolveColor(container.solidFill as Record<string, unknown>, themeColors);
  }
  if (container.gradFill && typeof container.gradFill === "object") {
    const gf = container.gradFill as Record<string, unknown>;
    const gsLst = gf.gsLst as Record<string, unknown> | undefined;
    const stops = asArray(gsLst?.gs as Record<string, unknown> | Record<string, unknown>[] | undefined);
    const parsedStops: Array<{ pos: number; color: string }> = [];
    for (const st of stops) {
      if (!st || typeof st !== "object") continue;
      const col = resolveColor(st, themeColors);
      if (col) {
        const pos = Math.round(Number(st["@_pos"] || 0) / 1000);
        parsedStops.push({ pos, color: col });
      }
    }
    if (parsedStops.length >= 2) {
      parsedStops.sort((a, b) => a.pos - b.pos);
      const lin = gf.lin as Record<string, unknown> | undefined;
      const ang = lin?.["@_ang"] ? Math.round(Number(lin["@_ang"]) / 60000 + 90) % 360 : 135;
      return `linear-gradient(${ang}deg, ${parsedStops.map((s) => `${s.color} ${s.pos}%`).join(", ")})`;
    }
    if (parsedStops.length === 1) return parsedStops[0].color;
  }
  return undefined;
}

async function parseThemeColors(zip: JSZip): Promise<Record<string, string>> {
  const colors: Record<string, string> = { ...DEFAULT_THEME_COLORS };
  const themeEntry = Object.keys(zip.files).find((f) => /^ppt\/theme\/theme\d+\.xml$/i.test(f));
  if (!themeEntry) return colors;
  try {
    const xml = await zip.files[themeEntry].async("string");
    const parsed = xmlParser.parse(xml) as Record<string, unknown>;
    const theme = parsed.theme as Record<string, unknown> | undefined;
    const themeElements = theme?.themeElements as Record<string, unknown> | undefined;
    const clrScheme = themeElements?.clrScheme as Record<string, unknown> | undefined;
    if (!clrScheme) return colors;

    for (const key of [
      "dk1",
      "lt1",
      "dk2",
      "lt2",
      "accent1",
      "accent2",
      "accent3",
      "accent4",
      "accent5",
      "accent6",
      "hlink",
      "folHlink",
    ]) {
      const node = clrScheme[key] as Record<string, unknown> | undefined;
      const resolved = resolveColor(node, colors);
      if (resolved) colors[key] = resolved;
    }
    colors.tx1 = colors.dk1;
    colors.bg1 = colors.lt1;
    colors.tx2 = colors.dk2;
    colors.bg2 = colors.lt2;
  } catch {
    // use defaults
  }
  return colors;
}

async function parseSlideSizeEmu(zip: JSZip): Promise<{ cx: number; cy: number }> {
  // Default PowerPoint 16:9 Widescreen (13.333in x 7.5in = 12192000 x 6858000 EMU)
  const fallback = { cx: 12192000, cy: 6858000 };
  const presFile = zip.files["ppt/presentation.xml"];
  if (!presFile) return fallback;
  try {
    const xml = await presFile.async("string");
    const parsed = xmlParser.parse(xml) as Record<string, unknown>;
    const pres = parsed.presentation as Record<string, unknown> | undefined;
    const sldSz = pres?.sldSz as Record<string, unknown> | undefined;
    const cx = Number(sldSz?.["@_cx"] || 0);
    const cy = Number(sldSz?.["@_cy"] || 0);
    if (cx > 1000000 && cy > 1000000) return { cx, cy };
  } catch {
    // ignore
  }
  return fallback;
}

interface XfrmBox {
  x: number;
  y: number;
  w: number;
  h: number;
  rot?: number;
}

function readXfrm(
  xfrm: Record<string, unknown> | undefined,
  parentBox: { x: number; y: number; w: number; h: number },
  chBox: { x: number; y: number; w: number; h: number }
): XfrmBox | null {
  if (!xfrm || typeof xfrm !== "object") return null;
  const off = xfrm.off as Record<string, unknown> | undefined;
  const ext = xfrm.ext as Record<string, unknown> | undefined;
  if (!off || !ext) return null;
  const rawX = Number(off["@_x"] ?? 0);
  const rawY = Number(off["@_y"] ?? 0);
  const rawW = Number(ext["@_cx"] ?? 0);
  const rawH = Number(ext["@_cy"] ?? 0);
  if (rawW <= 0 && rawH <= 0) return null;

  const scaleX = chBox.w > 0 ? parentBox.w / chBox.w : 1;
  const scaleY = chBox.h > 0 ? parentBox.h / chBox.h : 1;
  const rotRaw = xfrm["@_rot"] ? Number(xfrm["@_rot"]) / 60000 : 0;

  return {
    x: parentBox.x + (rawX - chBox.x) * scaleX,
    y: parentBox.y + (rawY - chBox.y) * scaleY,
    w: rawW * scaleX,
    h: rawH * scaleY,
    rot: rotRaw ? Math.round(rotRaw * 10) / 10 : undefined,
  };
}

function extractRichParagraphs(
  txBody: Record<string, unknown> | undefined,
  phType: string,
  themeColors: Record<string, string>,
  fallbackColor?: string
): SlideParagraph[] {
  if (!txBody || typeof txBody !== "object") return [];
  const pNodes = asArray(txBody.p as Record<string, unknown> | Record<string, unknown>[] | undefined);
  const paragraphs: SlideParagraph[] = [];

  const defaultFontByPh =
    phType === "ctrtitle"
      ? 34
      : phType === "title"
        ? 24
        : phType === "subtitle"
          ? 17
          : 14;

  for (const p of pNodes) {
    if (!p || typeof p !== "object") continue;
    const pPr = p.pPr as Record<string, unknown> | undefined;
    const algnRaw = String(pPr?.["@_algn"] || "").toLowerCase();
    const align: SlideParagraph["align"] =
      algnRaw === "ctr"
        ? "center"
        : algnRaw === "r"
          ? "right"
          : algnRaw === "just"
            ? "justify"
            : phType === "ctrtitle" || phType === "subtitle"
              ? "center"
              : "left";

    const level = Number(pPr?.["@_lvl"] || 0);
    let bullet: string | undefined;
    if (pPr && !("buNone" in pPr)) {
      if (pPr.buChar && typeof pPr.buChar === "object") {
        bullet = String((pPr.buChar as Record<string, unknown>)["@_char"] || "•");
      } else if ("buAutoNum" in pPr) {
        bullet = "•";
      }
    }

    const defRPr = pPr?.defRPr as Record<string, unknown> | undefined;
    const runs: SlideTextRun[] = [];
    const rNodes = asArray(p.r as Record<string, unknown> | Record<string, unknown>[] | undefined);
    const fldNodes = asArray(p.fld as Record<string, unknown> | Record<string, unknown>[] | undefined);

    for (const r of [...rNodes, ...fldNodes]) {
      if (!r || typeof r !== "object") continue;
      const rawText =
        typeof r.t === "string" || typeof r.t === "number"
          ? String(r.t)
          : r.t && typeof r.t === "object" && "#text" in (r.t as Record<string, unknown>)
            ? String((r.t as Record<string, unknown>)["#text"] || "")
            : "";
      if (!rawText) continue;

      const rPr = (r.rPr as Record<string, unknown> | undefined) || defRPr;
      const szRaw = rPr?.["@_sz"] ?? defRPr?.["@_sz"];
      const fontSizePt = szRaw ? Math.max(1, Math.min(250, Number(szRaw) / 100)) : defaultFontByPh;
      const bold =
        rPr?.["@_b"] === "1" ||
        rPr?.["@_b"] === 1 ||
        rPr?.["@_b"] === true ||
        (rPr?.["@_b"] === undefined && (phType === "title" || phType === "ctrtitle"));
      const italic = rPr?.["@_i"] === "1" || rPr?.["@_i"] === 1 || rPr?.["@_i"] === true;
      const underline = Boolean(rPr?.["@_u"] && rPr["@_u"] !== "none");
      const color =
        resolveFill(rPr, themeColors) ||
        resolveFill(defRPr, themeColors) ||
        fallbackColor;

      runs.push({
        text: rawText,
        face: String((rPr?.latin as Record<string,unknown>)?.["@_typeface"]||'').replace(/[^\p{L}\p{N} .-]/gu,'').slice(0,80),
        bold: bold || undefined,
        italic: italic || undefined,
        underline: underline || undefined,
        fontSizePt,
        color,
      });
    }

    if (runs.length === 0) {
      const fallbackChunks: string[] = [];
      collectStrings(p, fallbackChunks);
      const joined = fallbackChunks.join(" ").trim();
      if (joined) {
        runs.push({
          text: joined,
          fontSizePt: defaultFontByPh,
          bold: phType === "title" || phType === "ctrtitle" || undefined,
          color: fallbackColor,
        });
      }
    }

    if (runs.length > 0 && runs.some((r) => r.text.trim().length > 0)) {
      paragraphs.push({ runs, align, bullet, level: level > 0 ? level : undefined });
    }
  }

  return paragraphs;
}

function getDefaultPlaceholderBox(
  phType: string,
  slideW: number,
  slideH: number
): XfrmBox {
  if (phType === "ctrtitle") {
    return { x: slideW * 0.08, y: slideH * 0.24, w: slideW * 0.84, h: slideH * 0.22 };
  }
  if (phType === "subtitle") {
    return { x: slideW * 0.12, y: slideH * 0.5, w: slideW * 0.76, h: slideH * 0.2 };
  }
  if (phType === "title") {
    return { x: slideW * 0.05, y: slideH * 0.04, w: slideW * 0.9, h: slideH * 0.13 };
  }
  return { x: slideW * 0.05, y: slideH * 0.2, w: slideW * 0.9, h: slideH * 0.72 };
}

function parseTableRows(
  tbl: Record<string, unknown>,
  themeColors: Record<string, string>
): SlideElement["tableRows"] {
  const rows: NonNullable<SlideElement["tableRows"]> = [];
  const trNodes = asArray(tbl.tr as Record<string, unknown> | Record<string, unknown>[] | undefined);
  for (const tr of trNodes) {
    if (!tr || typeof tr !== "object") continue;
    const cells: NonNullable<SlideElement["tableRows"]>[number] = [];
    const tcNodes = asArray(tr.tc as Record<string, unknown> | Record<string, unknown>[] | undefined);
    for (const tc of tcNodes) {
      if (!tc || typeof tc !== "object") continue;
      const tcPr = tc.tcPr as Record<string, unknown> | undefined;
      const fill = resolveFill(tcPr, themeColors);
      const chunks: string[] = [];
      collectStrings(tc.txBody, chunks);
      const paras = extractRichParagraphs(
        tc.txBody as Record<string, unknown> | undefined,
        "",
        themeColors
      );
      const firstRun = paras[0]?.runs[0];
      cells.push({
        text: chunks.join(" ").replace(/\s+/g, " ").trim(),
        fill,
        bold: firstRun?.bold,
        color: firstRun?.color,
        align:
          paras[0]?.align === "center" || paras[0]?.align === "right"
            ? paras[0].align
            : "left",
      });
    }
    if (cells.length > 0) rows.push(cells);
  }
  return rows;
}

/**
 * Parse a real .pptx buffer (Office Open XML) into BOTH clean text metadata AND
 * faithful positioned 16:9 / 4:3 PowerPoint slide canvas layout!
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

  const [themeColors, slideSize] = await Promise.all([
    parseThemeColors(zip),
    parseSlideSizeEmu(zip),
  ]);

  // Cache decoded media files once across the whole deck so shared logos (e.g. CTUMP logo on 62 slides) are fast!
  const mediaCache = new Map<string, string | null>();
  const loadMediaDataUri = async (normalizedPath: string): Promise<string | null> => {
    if (mediaCache.has(normalizedPath)) return mediaCache.get(normalizedPath) || null;
    const mediaFile = zip.files[normalizedPath];
    if (!mediaFile) {
      mediaCache.set(normalizedPath, null);
      return null;
    }
    if (!/\.(png|jpe?g|webp|gif|svg)$/i.test(normalizedPath)) {
      mediaCache.set(normalizedPath, null);
      return null;
    }
    const imgBuf = await mediaFile.async("uint8array");
    if (imgBuf.length > 2_900_000) {
      mediaCache.set(normalizedPath, null);
      return null;
    }
    const ext = normalizedPath.split(".").pop()?.toLowerCase() || "png";
    const mime =
      ext === "jpg" || ext === "jpeg"
        ? "image/jpeg"
        : ext === "svg"
          ? "image/svg+xml"
          : `image/${ext}`;
    const uri = `data:${mime};base64,${await mediaFile.async("base64")}`;
    mediaCache.set(normalizedPath, uri);
    return uri;
  };

  // Optional master background fallback
  let masterBg: string | undefined;
  const masterFile = zip.files["ppt/slideMasters/slideMaster1.xml"];
  if (masterFile) {
    try {
      const mXml = await masterFile.async("string");
      const mParsed = xmlParser.parse(mXml) as Record<string, unknown>;
      const sldMaster = mParsed.sldMaster as Record<string, unknown> | undefined;
      const cSld = sldMaster?.cSld as Record<string, unknown> | undefined;
      const bg = cSld?.bg as Record<string, unknown> | undefined;
      const bgPr = bg?.bgPr as Record<string, unknown> | undefined;
      masterBg = resolveFill(bgPr, themeColors);
    } catch {
      // ignore
    }
  }

  const widthPt = Math.max(1,slideSize.cx/12700);
  const heightPt = Math.round((slideSize.cy / slideSize.cx) * widthPt);
  const slides: SlideData[] = [];

  for (let i = 0; i < slideEntries.length; i++) {
    const entryPath = slideEntries[i];
    const slideNum = i + 1;
    const xmlStr = await zip.files[entryPath].async("string");
    sequence=0;
    const parsed = xmlParser.parse(xmlStr) as Record<string, unknown>;
    const sld = parsed.sld as Record<string, unknown> | undefined;
    const cSld = sld?.cSld as Record<string, unknown> | undefined;
    const spTree = cSld?.spTree as Record<string, unknown> | undefined;

    // Load rels map: rId -> normalized ppt/media/... path
    const rIdToPath = new Map<string, string>();
    const relPath = `ppt/slides/_rels/slide${slideNum}.xml.rels`;
    if (zip.files[relPath]) {
      try {
        const relXml = await zip.files[relPath].async("string");
        const relParsed = xmlParser.parse(relXml) as Record<string, unknown>;
        const relsNode = relParsed.Relationships as Record<string, unknown> | undefined;
        const relList = asArray(
          relsNode?.Relationship as Record<string, unknown> | Record<string, unknown>[] | undefined
        );
        for (const rel of relList) {
          const rId = String(rel["@_Id"] || "");
          const target = String(rel["@_Target"] || "");
          if (rId && target) {
            rIdToPath.set(rId, target.replace(/^\.\.\//, "ppt/"));
          }
        }
      } catch {
        // ignore
      }
    }

    // Slide Background (Slide -> SlideLayout -> SlideMaster -> #FFFFFF)
    let background: string | undefined = masterBg || "#FFFFFF";
    let backgroundImage: string | undefined;

    // Check slideLayout background first if referenced in rels
    for (const targetPath of rIdToPath.values()) {
      if (/slideLayouts\/slideLayout\d+\.xml$/i.test(targetPath) && zip.files[targetPath]) {
        try {
          const layXml = await zip.files[targetPath].async("string");
          const layParsed = xmlParser.parse(layXml) as Record<string, unknown>;
          const sldLayout = layParsed.sldLayout as Record<string, unknown> | undefined;
          const layCSld = sldLayout?.cSld as Record<string, unknown> | undefined;
          const layBg = layCSld?.bg as Record<string, unknown> | undefined;
          const layBgPr = layBg?.bgPr as Record<string, unknown> | undefined;
          const layBgRef = layBg?.bgRef as Record<string, unknown> | undefined;
          const layFill = resolveFill(layBgPr, themeColors) || resolveColor(layBgRef, themeColors);
          if (layFill) background = layFill;
        } catch {
          // ignore
        }
        break;
      }
    }

    const bgNode = cSld?.bg as Record<string, unknown> | undefined;
    if (bgNode) {
      const bgPr = bgNode.bgPr as Record<string, unknown> | undefined;
      const bgRef = bgNode.bgRef as Record<string, unknown> | undefined;
      const bgFill = resolveFill(bgPr, themeColors) || resolveColor(bgRef, themeColors);
      if (bgFill) background = bgFill;
      const blipFill = bgPr?.blipFill as Record<string, unknown> | undefined;
      const blip = blipFill?.blip as Record<string, unknown> | undefined;
      const bgEmbed = String(blip?.["@_embed"] || "");
      if (bgEmbed && rIdToPath.has(bgEmbed)) {
        const uri = await loadMediaDataUri(rIdToPath.get(bgEmbed)!);
        if (uri) backgroundImage = uri;
      }
    }

    const elements: SlideElement[] = [];
    const titles: string[] = [];
    const bullets: string[] = [];
    const images: string[] = [];
    let orderCounter = 0;

    const fullBox = { x: 0, y: 0, w: slideSize.cx, h: slideSize.cy };

    const walkContainer = async (
      container: Record<string, unknown> | undefined,
      parentBox: { x: number; y: number; w: number; h: number },
      chBox: { x: number; y: number; w: number; h: number }
    ) => {
      if (!container || typeof container !== "object") return;

      // 1. Shapes (<p:sp>) — decorative shapes first (zIndex 10+), text shapes on top (zIndex 40+)
      for (const sp of asArray(container.sp as Record<string, unknown> | Record<string, unknown>[] | undefined)) {
        if (!sp || typeof sp !== "object") continue;
        const nvSpPr = sp.nvSpPr as Record<string, unknown> | undefined;
        const nvPr = nvSpPr?.nvPr as Record<string, unknown> | undefined;
        const ph = nvPr?.ph as Record<string, unknown> | undefined;
        const phType = String(ph?.["@_type"] || "").toLowerCase();

        // Skip slide number footer placeholder in bullets
        const spPr = sp.spPr as Record<string, unknown> | undefined;
        const box =
          readXfrm(spPr?.xfrm as Record<string, unknown> | undefined, parentBox, chBox) ||
          (phType && phType !== "sldnum" ? getDefaultPlaceholderBox(phType, slideSize.cx, slideSize.cy) : null);

        const fill = resolveFill(spPr, themeColors);
        const ln = spPr?.ln as Record<string, unknown> | undefined;
        const stroke = resolveFill(ln, themeColors);
        const strokeWidthPt = ln?.["@_w"]
          ? Math.max(0.75, Math.min(6, Number(ln["@_w"]) / 12700))
          : stroke
            ? 1
            : undefined;
        const prstGeom = spPr?.prstGeom as Record<string, unknown> | undefined;
        const geom = String(prstGeom?.["@_prst"] || "rect");

        const txBody = sp.txBody as Record<string, unknown> | undefined;
        const bodyPr = txBody?.bodyPr as Record<string, unknown> | undefined;
        const anchorRaw = String(bodyPr?.["@_anchor"] || "").toLowerCase();
        const vAlign: SlideElement["vAlign"] =
          anchorRaw === "ctr" ? "middle" : anchorRaw === "b" ? "bottom" : "top";

        // Style fallback text color if shape has dark fill
        const styleNode = sp.style as Record<string, unknown> | undefined;
        const fontRef = styleNode?.fontRef as Record<string, unknown> | undefined;
        const styleTextColor = resolveColor(fontRef, themeColors);
        const paragraphs = extractRichParagraphs(txBody, phType, themeColors, styleTextColor);

        // Collect summary title/bullets for search & accessibility
        const plainLines = paragraphs
          .map((p) => p.runs.map((r) => r.text).join("").trim())
          .filter(Boolean);
        if (plainLines.length > 0 && phType !== "sldnum" && phType !== "ftr" && phType !== "dt") {
          if (phType === "title" || phType === "ctrtitle") {
            titles.push(...plainLines);
          } else {
            bullets.push(...plainLines);
          }
        }

        if (box && (fill || stroke || paragraphs.length > 0)) {
          const hasText = paragraphs.length > 0;
          orderCounter += 1;
          elements.push({
            kind: "shape",
            x: Math.round((box.x / slideSize.cx) * 10000) / 100,
            y: Math.round((box.y / slideSize.cy) * 10000) / 100,
            w: Math.round((box.w / slideSize.cx) * 10000) / 100,
            h: Math.round((box.h / slideSize.cy) * 10000) / 100,
            rot: box.rot,
            zIndex: Number(sp['@_layer'])||orderCounter,
            inset:['t','r','b','l'].map((side,i)=>Number(bodyPr?.['@_'+side+'Ins']??(i%2?91440:45720))/12700),
            geom,
            fill,
            stroke,
            strokeWidthPt,
            vAlign,
            paragraphs: hasText ? paragraphs : undefined,
          });
        }
      }

      // 2. Pictures (<p:pic>)
      for (const pic of asArray(container.pic as Record<string, unknown> | Record<string, unknown>[] | undefined)) {
        if (!pic || typeof pic !== "object") continue;
        const blipFill = pic.blipFill as Record<string, unknown> | undefined;
        const blip = blipFill?.blip as Record<string, unknown> | undefined;
        const rId = String(blip?.["@_embed"] || "");
        const spPr = pic.spPr as Record<string, unknown> | undefined;
        const box = readXfrm(spPr?.xfrm as Record<string, unknown> | undefined, parentBox, chBox);
        if (!rId || !rIdToPath.has(rId) || !box) continue;

        const uri = await loadMediaDataUri(rIdToPath.get(rId)!);
        if (!uri) continue;
        if (images.length < 3) images.push(uri);

        const prstGeom = spPr?.prstGeom as Record<string, unknown> | undefined;
        const geom = String(prstGeom?.["@_prst"] || "rect");
        orderCounter += 1;
        elements.push({
          kind: "image",
          x: Math.round((box.x / slideSize.cx) * 10000) / 100,
          y: Math.round((box.y / slideSize.cy) * 10000) / 100,
          w: Math.round((box.w / slideSize.cx) * 10000) / 100,
          h: Math.round((box.h / slideSize.cy) * 10000) / 100,
          rot: box.rot,
          zIndex: Number(pic['@_layer'])||orderCounter,
          crop:['l','t','r','b'].map(k=>Number((blipFill?.srcRect as Record<string,unknown>)?.['@_'+k]||0)/100000),
          geom,
          imageSrc: uri,
        });
      }

      // 3. Tables (<p:graphicFrame>)
      for (const frame of asArray(
        container.graphicFrame as Record<string, unknown> | Record<string, unknown>[] | undefined
      )) {
        if (!frame || typeof frame !== "object") continue;
        const box = readXfrm(frame.xfrm as Record<string, unknown> | undefined, parentBox, chBox);
        const graphic = frame.graphic as Record<string, unknown> | undefined;
        const graphicData = graphic?.graphicData as Record<string, unknown> | undefined;
        const tbl = graphicData?.tbl as Record<string, unknown> | undefined;
        if (!tbl) continue;

        const tableRows = parseTableRows(tbl, themeColors);
        if (tableRows && tableRows.length > 0) {
          for (const row of tableRows) {
            const line = row.map((c) => c.text).filter(Boolean).join(" · ");
            if (line) bullets.push(line);
          }
          if (box) {
            orderCounter += 1;
            elements.push({
              kind: "table",
              x: Math.round((box.x / slideSize.cx) * 10000) / 100,
              y: Math.round((box.y / slideSize.cy) * 10000) / 100,
              w: Math.round((box.w / slideSize.cx) * 10000) / 100,
              h: Math.round((box.h / slideSize.cy) * 10000) / 100,
              zIndex: Number(frame['@_layer'])||orderCounter,
              tableRows,
            });
          }
        }
      }

      // 4. Nested Group Shapes (<p:grpSp>)
      for (const grp of asArray(
        container.grpSp as Record<string, unknown> | Record<string, unknown>[] | undefined
      )) {
        if (!grp || typeof grp !== "object") continue;
        const grpSpPr = grp.grpSpPr as Record<string, unknown> | undefined;
        const xfrm = grpSpPr?.xfrm as Record<string, unknown> | undefined;
        const grpBox = readXfrm(xfrm, parentBox, chBox);
        const chOff = xfrm?.chOff as Record<string, unknown> | undefined;
        const chExt = xfrm?.chExt as Record<string, unknown> | undefined;
        const nextParent = grpBox || parentBox;
        const nextCh =
          chOff && chExt
            ? {
                x: Number(chOff["@_x"] ?? 0),
                y: Number(chOff["@_y"] ?? 0),
                w: Number(chExt["@_cx"] ?? nextParent.w),
                h: Number(chExt["@_cy"] ?? nextParent.h),
              }
            : nextParent;
        await walkContainer(grp, nextParent, nextCh);
      }
    };

    await walkContainer(spTree, fullBox, fullBox);

    // Optional speaker notes (ONLY stored for lecturer — stripped from student APIs!)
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

    const title = titles[0] || bullets[0] || `${fallbackTitle} — Slide ${slideNum}`;
    const layout: SlideLayoutData | undefined =
      elements.length > 0
        ? {
            revision:2,
            widthPt,
            heightPt,
            background,
            backgroundImage,
            elements: elements.sort((a, b) => a.zIndex - b.zIndex),
          }
        : undefined;

    slides.push({
      index: slideNum,
      title,
      bullets: bullets.length > 0 ? bullets : ["(Nội dung trình chiếu trực quan trên slide)"],
      notes: notes || undefined,
      images: !layout && images.length > 0 ? images : undefined,
      layout,
    });
  }

  return slides;
}
