import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";

export interface ParsedExamQuestion {
  prompt: string;
  options: [string, string, string, string];
  correctOptionIndex: number;
}

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  removeNSPrefix: true,
  trimValues: false,
});

function colLettersToIndex(ref: string): number {
  const letters = ref.replace(/[0-9]/g, "").toUpperCase();
  let col = 0;
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, col - 1);
}

function normalizeText(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function parseAnswerIndex(raw: string): number {
  const clean = String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-D1-4]/g, "");
  if (clean === "A" || clean === "1") return 0;
  if (clean === "B" || clean === "2") return 1;
  if (clean === "C" || clean === "3") return 2;
  if (clean === "D" || clean === "4") return 3;
  return 0;
}

function parseCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function matrixToQuestions(matrix: string[][]): ParsedExamQuestion[] {
  const nonEmpty = matrix.filter((r) => r.some((c) => String(c || "").trim() !== ""));
  if (nonEmpty.length === 0) return [];

  let promptIdx = 0;
  let aIdx = 1;
  let bIdx = 2;
  let cIdx = 3;
  let dIdx = 4;
  let ansIdx = 5;
  let startRow = 0;

  // Detect header row in first 2 lines (require >= 2 recognized header columns)
  for (let r = 0; r < Math.min(2, nonEmpty.length); r++) {
    const row = nonEmpty[r];
    let matchCount = 0;
    let candPrompt = promptIdx;
    let candA = aIdx;
    let candB = bIdx;
    let candC = cIdx;
    let candD = dIdx;
    let candAns = ansIdx;

    row.forEach((cell, idx) => {
      const n = normalizeText(String(cell || ""));
      const ns = n.replace(/[\s_\-]+/g, "");
      if (!n) return;
      if (
        n.includes("cau hoi") ||
        ns === "cauhoi" ||
        n.includes("noi dung") ||
        ns === "noidung" ||
        n.includes("question") ||
        ns === "prompt"
      ) {
        candPrompt = idx;
        matchCount++;
      } else if (
        ns === "a" ||
        ns === "dapana" ||
        ns === "luachona" ||
        ns === "phuongana" ||
        ns === "optiona"
      ) {
        candA = idx;
        matchCount++;
      } else if (
        ns === "b" ||
        ns === "dapanb" ||
        ns === "luachonb" ||
        ns === "phuonganb" ||
        ns === "optionb"
      ) {
        candB = idx;
        matchCount++;
      } else if (
        ns === "c" ||
        ns === "dapanc" ||
        ns === "luachonc" ||
        ns === "phuonganc" ||
        ns === "optionc"
      ) {
        candC = idx;
        matchCount++;
      } else if (
        ns === "d" ||
        ns === "dapand" ||
        ns === "luachond" ||
        ns === "phuongand" ||
        ns === "optiond"
      ) {
        candD = idx;
        matchCount++;
      } else if (
        ns === "dapandung" ||
        ns === "dapan" ||
        n.includes("dap an dung") ||
        n.includes("answer") ||
        ns === "correct"
      ) {
        candAns = idx;
        matchCount++;
      }
    });

    if (matchCount >= 2) {
      promptIdx = candPrompt;
      aIdx = candA;
      bIdx = candB;
      cIdx = candC;
      dIdx = candD;
      ansIdx = candAns;
      startRow = r + 1;
      break;
    }
  }

  const out: ParsedExamQuestion[] = [];
  for (let r = startRow; r < nonEmpty.length; r++) {
    const row = nonEmpty[r];
    const prompt = String(row[promptIdx] || "").trim();
    const optA = String(row[aIdx] || "").trim();
    const optB = String(row[bIdx] || "").trim();
    const optC = String(row[cIdx] || "").trim();
    const optD = String(row[dIdx] || "").trim();
    const ansRaw = String(row[ansIdx] || "A").trim();

    if (!prompt || (!optA && !optB)) continue;
    out.push({
      prompt,
      options: [optA, optB, optC, optD],
      correctOptionIndex: parseAnswerIndex(ansRaw),
    });
  }
  return out;
}

export async function parseXlsxQuestions(buffer: Buffer): Promise<ParsedExamQuestion[]> {
  const zip = await JSZip.loadAsync(buffer);
  const sharedStrings: string[] = [];
  const ssFile = zip.files["xl/sharedStrings.xml"];
  if (ssFile) {
    const ssXml = await ssFile.async("string");
    const parsed = xmlParser.parse(ssXml) as Record<string, unknown>;
    const sst = parsed.sst as Record<string, unknown> | undefined;
    const siList = sst?.si ? (Array.isArray(sst.si) ? sst.si : [sst.si]) : [];
    for (const si of siList) {
      if (typeof si === "string") sharedStrings.push(si);
      else if (si && typeof si === "object") {
        const obj = si as Record<string, unknown>;
        if (typeof obj.t === "string" || typeof obj.t === "number") {
          sharedStrings.push(String(obj.t));
        } else if (obj.t && typeof obj.t === "object" && "#text" in (obj.t as Record<string, unknown>)) {
          sharedStrings.push(String((obj.t as Record<string, unknown>)["#text"] || ""));
        } else if (Array.isArray(obj.r)) {
          sharedStrings.push(
            obj.r
              .map((run: Record<string, unknown>) =>
                typeof run.t === "object" && run.t !== null
                  ? String((run.t as Record<string, unknown>)["#text"] || "")
                  : String(run.t || "")
              )
              .join("")
          );
        } else {
          sharedStrings.push("");
        }
      }
    }
  }

  const sheetEntry = Object.keys(zip.files)
    .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
    .sort()[0];
  if (!sheetEntry) {
    throw new Error("Không tìm thấy trang tính hợp lệ trong tệp Excel (.xlsx).");
  }

  const sheetXml = await zip.files[sheetEntry].async("string");
  const sheetParsed = xmlParser.parse(sheetXml) as Record<string, unknown>;
  const worksheet = sheetParsed.worksheet as Record<string, unknown> | undefined;
  const sheetData = worksheet?.sheetData as Record<string, unknown> | undefined;
  const rowNodes = sheetData?.row
    ? Array.isArray(sheetData.row)
      ? sheetData.row
      : [sheetData.row]
    : [];

  const matrix: string[][] = [];
  for (const rowNode of rowNodes) {
    if (!rowNode || typeof rowNode !== "object") continue;
    const cList = (rowNode as Record<string, unknown>).c;
    const cells = cList ? (Array.isArray(cList) ? cList : [cList]) : [];
    const rowArr: string[] = [];
    for (const cell of cells) {
      if (!cell || typeof cell !== "object") continue;
      const cObj = cell as Record<string, unknown>;
      const ref = String(cObj["@_r"] || "");
      const colIdx = ref ? colLettersToIndex(ref) : rowArr.length;
      const cellType = String(cObj["@_t"] || "");
      let val = "";
      if (cellType === "s") val = sharedStrings[Number(cObj.v)] ?? "";
      else if (cellType === "inlineStr") {
        const isNode = cObj.is as Record<string, unknown> | undefined;
        val = String(isNode?.t || "");
      } else if (cObj.v !== undefined && cObj.v !== null) {
        val = String(cObj.v);
      }
      rowArr[colIdx] = val.trim();
    }
    matrix.push(rowArr);
  }

  return matrixToQuestions(matrix);
}

export function parseCsvQuestions(rawText: string): ParsedExamQuestion[] {
  const cleaned = rawText.replace(/^\uFEFF/, "");
  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];
  const first = lines[0];
  const delimiter = first.includes("\t")
    ? "\t"
    : first.includes(";") && !first.includes(",")
      ? ";"
      : ",";
  const matrix = lines.map((line) => parseCsvLine(line, delimiter));
  return matrixToQuestions(matrix);
}

/**
 * Parse Vietnamese plain-text quiz files exported from Word / Notepad:
 * Example:
 * Câu 1: Cơ quan ban hành Hiến pháp là?
 * A. Chính phủ
 * *B. Quốc hội
 * C. Tòa án
 * D. Bộ Y tế
 * Đáp án: B
 */
export function parseTextQuestions(rawText: string): ParsedExamQuestion[] {
  const cleaned = rawText.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
  const lines = cleaned.split("\n").map((l) => l.trim()).filter(Boolean);
  const out: ParsedExamQuestion[] = [];

  let currentPrompt = "";
  let currentOpts: [string, string, string, string] = ["", "", "", ""];
  let currentCorrect = 0;

  const flush = () => {
    if (currentPrompt && (currentOpts[0] || currentOpts[1])) {
      out.push({
        prompt: currentPrompt,
        options: [...currentOpts] as [string, string, string, string],
        correctOptionIndex: currentCorrect,
      });
    }
    currentPrompt = "";
    currentOpts = ["", "", "", ""];
    currentCorrect = 0;
  };

  for (const line of lines) {
    const optMatch = line.match(/^(\*)?\s*([A-Da-d])[\.\)\:]\s*(.+)$/);
    const ansMatch = line.match(/^(?:Đáp án|Dap an|Answer|Correct)\s*[:\-]\s*([A-Da-d1-4])/i);
    const qHeaderMatch = line.match(/^(?:Câu|Cau|Question|Q)?\s*\d+[\.\)\:]\s*(.+)$/i);

    if (ansMatch) {
      currentCorrect = parseAnswerIndex(ansMatch[1]);
    } else if (optMatch) {
      const starred = Boolean(optMatch[1]);
      const idx = parseAnswerIndex(optMatch[2]);
      currentOpts[idx] = optMatch[3].trim();
      if (starred) currentCorrect = idx;
    } else if (qHeaderMatch) {
      if (currentPrompt && (currentOpts[0] || currentOpts[1])) flush();
      currentPrompt = qHeaderMatch[1].trim();
    } else {
      if (currentPrompt && (currentOpts[0] || currentOpts[1])) {
        flush();
        currentPrompt = line;
      } else {
        currentPrompt = currentPrompt ? `${currentPrompt} ${line}` : line;
      }
    }
  }
  flush();
  return out;
}

export function parseJsonQuestions(rawText: string): ParsedExamQuestion[] {
  const parsed = JSON.parse(rawText);
  const arr = Array.isArray(parsed) ? parsed : Array.isArray(parsed.questions) ? parsed.questions : [];
  return arr
    .filter((q: Record<string, unknown>) => q && String(q.prompt || q.question || "").trim())
    .map((q: Record<string, unknown>) => {
      const opts = Array.isArray(q.options) ? q.options.map((o) => String(o || "").trim()) : [];
      return {
        prompt: String(q.prompt || q.question).trim(),
        options: [opts[0] || "", opts[1] || "", opts[2] || "", opts[3] || ""] as [
          string,
          string,
          string,
          string,
        ],
        correctOptionIndex:
          typeof q.correctOptionIndex === "number"
            ? Math.max(0, Math.min(3, q.correctOptionIndex))
            : parseAnswerIndex(String(q.answer || q.correct || "A")),
      };
    });
}
