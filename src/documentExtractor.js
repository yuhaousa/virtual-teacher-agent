import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";

const textExtensions = new Set([".txt", ".md", ".markdown", ".csv"]);

export async function extractDocumentText({ buffer, filename = "", fallbackText = "" }) {
  const extension = getExtension(filename);

  if (!buffer?.length && fallbackText?.trim()) {
    return fallbackText.trim();
  }

  if (!buffer?.length) {
    return "";
  }

  if (textExtensions.has(extension)) {
    return buffer.toString("utf8").trim();
  }

  if (extension === ".pdf") {
    const parser = new PDFParse({ data: buffer });
    const result = await parser.getText();
    await parser.destroy();
    return result.text.trim();
  }

  if (extension === ".docx") {
    const result = await mammoth.extractRawText({ buffer });
    return result.value.trim();
  }

  throw new UnsupportedDocumentError(filename);
}

export function getSupportedDocumentTypes() {
  return [".pdf", ".docx", ".txt", ".md", ".csv"];
}

export class UnsupportedDocumentError extends Error {
  constructor(filename) {
    super(`Unsupported file type: ${filename || "unknown file"}`);
    this.name = "UnsupportedDocumentError";
    this.statusCode = 415;
  }
}

function getExtension(filename) {
  const match = String(filename || "").toLowerCase().match(/\.[a-z0-9]+$/);
  return match ? match[0] : "";
}
