import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = fileURLToPath(new URL(".", import.meta.url));
export const databasePath = join(__dirname, "..", "data", "database.json");

export function createDefaultData() {
  const defaultCourse = {
    id: "course-1",
    title: "Foundations Course",
    subject: "Science",
    gradeLevel: "6",
    teacherId: "teacher-1"
  };

  return {
    activeCourseId: defaultCourse.id,
    course: defaultCourse,
    courses: [defaultCourse],
    strategy: {
      objectives: "Help students understand the uploaded material and practice with short questions.",
      tone: "friendly",
      pacing: "balanced",
      assessmentStyle: "guided practice",
      teachingMethod: "Explain, show an example, ask a question, then give feedback.",
      guardrails: "Use age-appropriate language. Do not give final answers before offering a hint."
    },
    materials: [
      {
        id: "material-1",
        courseId: defaultCourse.id,
        title: "Sample: Photosynthesis",
        text: "Photosynthesis is the process plants use to make food. Plants use sunlight, water, and carbon dioxide to produce glucose and oxygen. Chlorophyll in leaves captures light energy. The glucose gives the plant energy to grow, while oxygen is released into the air.",
        createdAt: new Date().toISOString()
      }
    ],
    resources: [],
    vectorIndex: {
      provider: "json-local",
      embeddingModel: "local-hash-embedding",
      courses: {}
    },
    agentSetup: {
      runtime: "local-graph",
      packageName: "@langchain/langgraph",
      provider: "openai",
      model: "gpt-4.1-mini",
      embeddingModel: "text-embedding-3-small",
      vectorStore: "json-local",
      retrievalTopK: 3,
      status: "draft",
      notes: "Use local graph mode for MVP. Install official LangGraph package before production agent orchestration.",
      checklist: {
        langGraphInstalled: false,
        llmConfigured: false,
        vectorStoreConfigured: false,
        materialsIndexed: false,
        safetyReviewed: false
      },
      updatedAt: new Date().toISOString()
    },
    students: {
      "student-1": {
        id: "student-1",
        name: "Alex",
        gradeLevel: "6",
        strengths: ["curiosity"],
        needsSupport: ["explaining answers with evidence"],
        mastery: {},
        messages: []
      }
    }
  };
}

export async function loadDatabase() {
  try {
    const raw = await readFile(databasePath, "utf8");
    return mergeWithDefaults(JSON.parse(raw));
  } catch (error) {
    if (error.code !== "ENOENT") {
      throw error;
    }

    const defaults = createDefaultData();
    await saveDatabase(defaults);
    return defaults;
  }
}

export async function saveDatabase(data) {
  await mkdir(dirname(databasePath), { recursive: true });
  await writeFile(databasePath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

function mergeWithDefaults(data) {
  const defaults = createDefaultData();
  const legacyCourse = {
    ...defaults.course,
    ...(data.course || {})
  };
  const courses = Array.isArray(data.courses) && data.courses.length > 0 ? data.courses : [legacyCourse];
  const activeCourseId = data.activeCourseId || legacyCourse.id || courses[0].id;
  const materials = Array.isArray(data.materials)
    ? data.materials.map((material) => ({
        ...material,
        courseId: material.courseId || activeCourseId
      }))
    : defaults.materials;

  return {
    ...defaults,
    ...data,
    activeCourseId,
    course: courses.find((course) => course.id === activeCourseId) || courses[0],
    courses,
    strategy: {
      ...defaults.strategy,
      ...(data.strategy || {})
    },
    materials,
    resources: Array.isArray(data.resources) ? data.resources : defaults.resources,
    vectorIndex: {
      ...defaults.vectorIndex,
      ...(data.vectorIndex || {}),
      courses: {
        ...defaults.vectorIndex.courses,
        ...(data.vectorIndex?.courses || {})
      }
    },
    agentSetup: {
      ...defaults.agentSetup,
      ...(data.agentSetup || {}),
      checklist: {
        ...defaults.agentSetup.checklist,
        ...(data.agentSetup?.checklist || {})
      }
    },
    students: {
      ...defaults.students,
      ...(data.students || {})
    }
  };
}
