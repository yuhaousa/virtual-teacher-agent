import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { extractDocumentText, getSupportedDocumentTypes } from "./documentExtractor.js";
import {
  addCourse,
  addMaterial,
  getActiveCourse,
  getCourseMaterials,
  getCourseResources,
  initializeStore,
  setActiveCourse,
  store,
  updateAgentSetup,
  updateStrategy
} from "./store.js";
import { generateTeachingResource } from "./teachingTools.js";
import { runTutorGraph } from "./tutorGraph.js";
import { getVectorIndexStatus, rebuildVectorIndex, searchVectorIndex } from "./vectorStore.js";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
const publicDir = normalize(join(__dirname, "..", "public"));
const port = Number(process.env.PORT || 3000);

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml"
};

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host}`);

    if (url.pathname.startsWith("/api/")) {
      await handleApi(request, response, url);
      return;
    }

    await serveStatic(url.pathname, response);
  } catch (error) {
    console.error(error);
    sendJson(response, error.statusCode || 500, {
      error: error.statusCode ? error.message : "Internal server error"
    });
  }
});

await initializeStore();

server.listen(port, () => {
  console.log(`K-12 AI Virtual Teacher running at http://localhost:${port}`);
});

async function handleApi(request, response, url) {
  if (request.method === "GET" && url.pathname === "/api/bootstrap") {
    sendJson(response, 200, {
      course: getActiveCourse(),
      courses: getCoursesWithCounts(),
      activeCourseId: store.activeCourseId,
      strategy: store.strategy,
      materials: getCourseMaterials(),
      resources: getCourseResources(),
      agentSetup: store.agentSetup,
      vectorIndex: getVectorIndexStatus(),
      student: store.students["student-1"],
      supportedUploads: getSupportedDocumentTypes()
    });
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/courses") {
    const body = await readJson(request);
    const course = await addCourse(body);
    sendJson(response, 201, {
      course,
      courses: getCoursesWithCounts(),
      activeCourseId: store.activeCourseId,
      materials: getCourseMaterials()
    });
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/courses/active") {
    const body = await readJson(request);
    const course = await setActiveCourse(body.courseId);
    sendJson(response, 200, {
      course,
      courses: getCoursesWithCounts(),
      activeCourseId: store.activeCourseId,
      materials: getCourseMaterials(),
      resources: getCourseResources()
    });
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/materials") {
    const body = await readMaterialPayload(request);
    const material = await addMaterial(body);
    sendJson(response, 201, {
      material,
      materials: getCourseMaterials(body.courseId || store.activeCourseId),
      courses: getCoursesWithCounts()
    });
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/strategy") {
    const body = await readJson(request);
    const strategy = await updateStrategy(body);
    sendJson(response, 200, { course: getActiveCourse(), courses: getCoursesWithCounts(), strategy });
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/admin/agent-setup") {
    const body = await readJson(request);
    const agentSetup = await updateAgentSetup(body);
    sendJson(response, 200, { agentSetup });
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/admin/vector-index/rebuild") {
    const body = await readJson(request);
    const vectorIndex = await rebuildVectorIndex(body.courseId || store.activeCourseId);
    sendJson(response, 200, { vectorIndex, agentSetup: store.agentSetup });
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/admin/vector-index/search") {
    const body = await readJson(request);
    const results = searchVectorIndex(body.query || "", body.courseId || store.activeCourseId, body.topK || store.agentSetup.retrievalTopK);
    sendJson(response, 200, { results });
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/tools/generate") {
    const body = await readJson(request);
    const resource = await generateTeachingResource(body);
    sendJson(response, 201, { resource, resources: getCourseResources() });
    return;
  }

  if (request.method === "POST" && url.pathname === "/api/tutor/chat") {
    const body = await readJson(request);

    if (!body.message || !String(body.message).trim()) {
      sendJson(response, 400, { error: "Message is required." });
      return;
    }

    const result = await runTutorGraph({
      studentId: body.studentId || "student-1",
      message: body.message
    });
    sendJson(response, 200, result);
    return;
  }

  sendJson(response, 404, { error: "Not found." });
}

async function serveStatic(pathname, response) {
  const safePath = pathname === "/" ? "/index.html" : pathname;
  const requestedPath = normalize(join(publicDir, safePath));

  if (!requestedPath.startsWith(publicDir)) {
    sendJson(response, 403, { error: "Forbidden." });
    return;
  }

  try {
    const file = await readFile(requestedPath);
    response.writeHead(200, {
      "content-type": mimeTypes[extname(requestedPath)] || "application/octet-stream"
    });
    response.end(file);
  } catch {
    const fallback = await readFile(join(publicDir, "index.html"));
    response.writeHead(200, { "content-type": mimeTypes[".html"] });
    response.end(fallback);
  }
}

async function readJson(request) {
  let data = "";

  for await (const chunk of request) {
    data += chunk;
  }

  return data ? JSON.parse(data) : {};
}

async function readMaterialPayload(request) {
  const contentType = request.headers["content-type"] || "";

  if (!contentType.includes("multipart/form-data")) {
    const body = await readJson(request);
    return {
      title: body.title,
      courseId: body.courseId || store.activeCourseId,
      text: body.text
    };
  }

  const form = await readMultipartForm(request, contentType);
  const file = form.files.file;
  const fallbackText = form.fields.text || "";
  const extractedText = await extractDocumentText({
    buffer: file?.buffer,
    filename: file?.filename,
    fallbackText
  });

  if (!extractedText.trim()) {
    const error = new Error("No readable text found in the uploaded material.");
    error.statusCode = 400;
    throw error;
  }

  return {
    title: form.fields.title || file?.filename || "Untitled material",
    courseId: form.fields.courseId || store.activeCourseId,
    text: extractedText
  };
}

async function readMultipartForm(request, contentType) {
  const boundary = getMultipartBoundary(contentType);

  if (!boundary) {
    const error = new Error("Missing multipart boundary.");
    error.statusCode = 400;
    throw error;
  }

  const chunks = [];
  for await (const chunk of request) {
    chunks.push(chunk);
  }

  const body = Buffer.concat(chunks);
  const parts = body.toString("latin1").split(`--${boundary}`);
  const fields = {};
  const files = {};

  for (const part of parts) {
    if (!part || part === "--\r\n" || part === "--") {
      continue;
    }

    const separatorIndex = part.indexOf("\r\n\r\n");
    if (separatorIndex === -1) {
      continue;
    }

    const rawHeaders = part.slice(0, separatorIndex);
    let rawContent = part.slice(separatorIndex + 4);

    if (rawContent.endsWith("\r\n")) {
      rawContent = rawContent.slice(0, -2);
    }

    const disposition = rawHeaders.match(/content-disposition:\s*form-data;([^\r\n]+)/i)?.[1] || "";
    const name = disposition.match(/name="([^"]+)"/)?.[1];
    const filename = disposition.match(/filename="([^"]*)"/)?.[1];

    if (!name) {
      continue;
    }

    const content = Buffer.from(rawContent, "latin1");

    if (filename) {
      files[name] = {
        filename,
        contentType: rawHeaders.match(/content-type:\s*([^\r\n]+)/i)?.[1] || "application/octet-stream",
        buffer: content
      };
    } else {
      fields[name] = content.toString("utf8");
    }
  }

  return { fields, files };
}

function getMultipartBoundary(contentType) {
  return contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i)?.[1] || contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i)?.[2];
}

function sendJson(response, status, payload) {
  response.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(payload));
}

function getCoursesWithCounts() {
  return store.courses.map((course) => ({
    ...course,
    materialCount: store.materials.filter((material) => material.courseId === course.id).length
  }));
}
