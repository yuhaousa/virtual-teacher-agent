import { createDefaultData, loadDatabase, saveDatabase } from "./database.js";

export let store = createDefaultData();

export async function initializeStore() {
  store = await loadDatabase();
  syncActiveCourse();
  if (hasLangGraphDependency()) {
    store.agentSetup = {
      ...store.agentSetup,
      runtime: store.agentSetup.runtime === "local-graph" ? "langgraph" : store.agentSetup.runtime,
      checklist: {
        ...store.agentSetup.checklist,
        langGraphInstalled: true,
        vectorStoreConfigured: hasVectorStoreDependency() || store.agentSetup.checklist.vectorStoreConfigured
      },
      updatedAt: new Date().toISOString()
    };
    await persistStore();
  }
  return store;
}

export async function persistStore() {
  await saveDatabase(store);
}

export async function getStudent(studentId = "student-1") {
  if (!store.students[studentId]) {
    store.students[studentId] = {
      id: studentId,
      name: "Student",
      gradeLevel: store.course.gradeLevel,
      strengths: [],
      needsSupport: [],
      mastery: {},
      messages: []
    };
    await persistStore();
  }

  return store.students[studentId];
}

export function getActiveCourse() {
  syncActiveCourse();
  return store.course;
}

export function getCourseMaterials(courseId = store.activeCourseId) {
  return store.materials.filter((material) => material.courseId === courseId);
}

export function getCourseResources(courseId = store.activeCourseId) {
  return store.resources.filter((resource) => !resource.courseId || resource.courseId === courseId);
}

export async function addCourse({ title, subject, gradeLevel }) {
  const course = {
    id: `course-${Date.now()}`,
    title: title?.trim() || "Untitled Course",
    subject: subject?.trim() || "General",
    gradeLevel: gradeLevel?.trim() || "K-12",
    teacherId: "teacher-1",
    createdAt: new Date().toISOString()
  };

  store.courses.unshift(course);
  store.activeCourseId = course.id;
  syncActiveCourse();
  await persistStore();
  return course;
}

export async function setActiveCourse(courseId) {
  const course = store.courses.find((item) => item.id === courseId);

  if (!course) {
    const error = new Error("Course not found.");
    error.statusCode = 404;
    throw error;
  }

  store.activeCourseId = course.id;
  syncActiveCourse();
  await persistStore();
  return course;
}

export async function addMaterial({ title, text, courseId = store.activeCourseId }) {
  const material = {
    id: `material-${Date.now()}`,
    courseId,
    title: title?.trim() || "Untitled material",
    text: text?.trim() || "",
    createdAt: new Date().toISOString()
  };

  store.materials.unshift(material);
  await persistStore();
  return material;
}

export async function updateStrategy(nextStrategy) {
  store.strategy = {
    ...store.strategy,
    ...nextStrategy
  };

  if (nextStrategy.gradeLevel) {
    store.course.gradeLevel = nextStrategy.gradeLevel;
  }

  if (nextStrategy.subject) {
    store.course.subject = nextStrategy.subject;
  }

  store.courses = store.courses.map((course) => {
    if (course.id !== store.activeCourseId) {
      return course;
    }

    return {
      ...course,
      subject: store.course.subject,
      gradeLevel: store.course.gradeLevel
    };
  });

  await persistStore();
  return store.strategy;
}

export async function updateAgentSetup(nextSetup) {
  const checklist = {
    ...store.agentSetup.checklist,
    ...(nextSetup.checklist || {})
  };

  store.agentSetup = {
    ...store.agentSetup,
    ...nextSetup,
    checklist,
    retrievalTopK: Number(nextSetup.retrievalTopK || store.agentSetup.retrievalTopK || 3),
    updatedAt: new Date().toISOString()
  };

  await persistStore();
  return store.agentSetup;
}

function hasLangGraphDependency() {
  try {
    return Boolean(awaitlessImportMetaResolve("@langchain/langgraph"));
  } catch {
    return false;
  }
}

function hasVectorStoreDependency() {
  try {
    return Boolean(awaitlessImportMetaResolve("chromadb"));
  } catch {
    return false;
  }
}

function awaitlessImportMetaResolve(packageName) {
  return import.meta.resolve(packageName);
}

function syncActiveCourse() {
  if (!Array.isArray(store.courses) || store.courses.length === 0) {
    store.courses = [store.course];
  }

  const activeCourse = store.courses.find((course) => course.id === store.activeCourseId) || store.courses[0];
  store.activeCourseId = activeCourse.id;
  store.course = activeCourse;
}
