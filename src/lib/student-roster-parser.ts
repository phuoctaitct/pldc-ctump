import JSZip from "jszip";
import { XMLParser } from "fast-xml-parser";
import { STUDENT_EMAIL_SUFFIX } from "./security";

export interface ParsedStudentRow {
  email: string;
  fullName: string;
  studentCode: string;
  className: string;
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

/**
 * Convert 2D rows (from .xlsx or .csv) into clean CTUMP Student objects.
 * Automatically detects Vietnamese/English columns (Email, MSSV, Họ tên, Lớp)
 * and synthesizes @student.ctump.edu.vn if only MSSV is provided.
 */
function rowsToStudents(matrix: string[][]): ParsedStudentRow[] {
  const nonEmpty = matrix.filter((r) => r.some((cell) => String(cell || "").trim() !== ""));
  if (nonEmpty.length === 0) return [];

  let emailIdx = -1;
  let codeIdx = -1;
  let nameIdx = -1;
  let classIdx = -1;
  let startRow = 0;

  // Detect header row in first 3 lines
  for (let r = 0; r < Math.min(3, nonEmpty.length); r++) {
    const row = nonEmpty[r];
    let matchedAny = false;
    row.forEach((cell, idx) => {
      const norm = normalizeText(String(cell || ""));
      if (!norm) return;
      if (norm.includes("email") || norm.includes("mail")) {
        emailIdx = idx;
        matchedAny = true;
      } else if (
        norm.includes("mssv") ||
        norm.includes("ma sv") ||
        norm.includes("ma sinh vien") ||
        norm === "code" ||
        norm === "id"
      ) {
        codeIdx = idx;
        matchedAny = true;
      } else if (
        norm.includes("ho ten") ||
        norm.includes("ho va ten") ||
        norm.includes("full name") ||
        norm === "ten" ||
        norm === "name"
      ) {
        nameIdx = idx;
        matchedAny = true;
      } else if (norm.includes("lop") || norm.includes("class")) {
        classIdx = idx;
        matchedAny = true;
      }
    });
    if (matchedAny) {
      startRow = r + 1;
      break;
    }
  }

  // Fallback positional mapping if no header row detected
  if (emailIdx === -1 && codeIdx === -1) {
    const first = nonEmpty[0];
    const hasEmailInFirst = first.some((c) => String(c || "").includes("@"));
    if (hasEmailInFirst) {
      emailIdx = first.findIndex((c) => String(c || "").includes("@"));
      nameIdx = emailIdx === 0 ? 1 : 0;
      classIdx = 2;
    } else {
      // Assume: MSSV, Họ tên, Lớp (hoặc Email, Họ tên, Lớp)
      codeIdx = 0;
      nameIdx = 1;
      classIdx = 2;
    }
  }

  const students: ParsedStudentRow[] = [];
  for (let r = startRow; r < nonEmpty.length; r++) {
    const row = nonEmpty[r];
    const rawEmail = emailIdx >= 0 ? String(row[emailIdx] || "").trim().toLowerCase() : "";
    const rawCode = codeIdx >= 0 ? String(row[codeIdx] || "").trim() : "";
    const rawName = nameIdx >= 0 ? String(row[nameIdx] || "").trim() : "";
    const rawClass = classIdx >= 0 ? String(row[classIdx] || "").trim() : "";

    let email = rawEmail;
    let studentCode = rawCode.toUpperCase();

    if (!email && studentCode) {
      const cleanCode = studentCode.replace(/[^a-zA-Z0-9._-]/g, "").toLowerCase();
      if (cleanCode) email = `${cleanCode}${STUDENT_EMAIL_SUFFIX}`;
    }
    if (email && !studentCode) {
      studentCode = email.split("@")[0].toUpperCase();
    }
    if (!email) continue;

    students.push({
      email,
      studentCode,
      fullName: rawName || `Sinh viên ${studentCode}`,
      className: rawClass || "CTUMP",
    });
  }

  return students;
}

/**
 * Parse .xlsx (Office Open XML Spreadsheet) using JSZip + fast-xml-parser.
 */
export async function parseXlsxStudents(buffer: Buffer): Promise<ParsedStudentRow[]> {
  const zip = await JSZip.loadAsync(buffer);

  // Read sharedStrings if present
  const sharedStrings: string[] = [];
  const ssFile = zip.files["xl/sharedStrings.xml"];
  if (ssFile) {
    const ssXml = await ssFile.async("string");
    const parsed = xmlParser.parse(ssXml) as Record<string, unknown>;
    const sst = parsed.sst as Record<string, unknown> | undefined;
    const siList = sst?.si ? (Array.isArray(sst.si) ? sst.si : [sst.si]) : [];
    for (const si of siList) {
      if (typeof si === "string") {
        sharedStrings.push(si);
      } else if (si && typeof si === "object") {
        const obj = si as Record<string, unknown>;
        if (typeof obj.t === "string" || typeof obj.t === "number") {
          sharedStrings.push(String(obj.t));
        } else if (obj.t && typeof obj.t === "object" && "#text" in (obj.t as Record<string, unknown>)) {
          sharedStrings.push(String((obj.t as Record<string, unknown>)["#text"] || ""));
        } else if (Array.isArray(obj.r)) {
          const text = obj.r
            .map((run: Record<string, unknown>) =>
              typeof run.t === "object" && run.t !== null
                ? String((run.t as Record<string, unknown>)["#text"] || "")
                : String(run.t || "")
            )
            .join("");
          sharedStrings.push(text);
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
    throw new Error("Không tìm thấy sheet dữ liệu hợp lệ trong tệp Excel (.xlsx).");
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
      if (cellType === "s") {
        const idx = Number(cObj.v);
        val = sharedStrings[idx] ?? "";
      } else if (cellType === "inlineStr") {
        const isNode = cObj.is as Record<string, unknown> | undefined;
        val = String(isNode?.t || "");
      } else if (cObj.v !== undefined && cObj.v !== null) {
        val = String(cObj.v);
      }
      rowArr[colIdx] = val.trim();
    }
    matrix.push(rowArr);
  }

  return rowsToStudents(matrix);
}

/**
 * Parse .csv or .txt student roster file.
 */
export function parseCsvStudents(rawText: string): ParsedStudentRow[] {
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
  return rowsToStudents(matrix);
}
