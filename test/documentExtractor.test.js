import assert from "node:assert/strict";
import test from "node:test";
import { extractDocumentText, getSupportedDocumentTypes, UnsupportedDocumentError } from "../src/documentExtractor.js";

test("extracts browser-readable text uploads", async () => {
  const text = await extractDocumentText({
    filename: "lesson-notes.md",
    buffer: Buffer.from("# Lesson\nPlants need light.", "utf8")
  });

  assert.equal(text, "# Lesson\nPlants need light.");
});

test("reports supported upload formats", () => {
  assert.deepEqual(getSupportedDocumentTypes(), [".pdf", ".docx", ".txt", ".md", ".csv"]);
});

test("rejects unsupported file types", async () => {
  await assert.rejects(
    extractDocumentText({
      filename: "old-word-file.doc",
      buffer: Buffer.from("legacy binary")
    }),
    UnsupportedDocumentError
  );
});
