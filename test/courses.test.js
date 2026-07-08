import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import {
  addCourse,
  addMaterial,
  initializeStore,
  persistStore,
  setActiveCourse,
  store
} from "../src/store.js";

let originalCourses;
let originalCourse;
let originalActiveCourseId;
let originalMaterials;

before(async () => {
  await initializeStore();
  originalCourses = structuredClone(store.courses);
  originalCourse = structuredClone(store.course);
  originalActiveCourseId = store.activeCourseId;
  originalMaterials = structuredClone(store.materials);
});

after(async () => {
  store.courses = structuredClone(originalCourses);
  store.course = structuredClone(originalCourse);
  store.activeCourseId = originalActiveCourseId;
  store.materials = structuredClone(originalMaterials);
  await persistStore();
});

test("creates a course and links materials to it", async () => {
  const course = await addCourse({
    title: "Grade 7 Math",
    subject: "Math",
    gradeLevel: "7"
  });

  assert.equal(store.activeCourseId, course.id);

  const material = await addMaterial({
    title: "Fractions",
    text: "Fractions represent parts of a whole."
  });

  assert.equal(material.courseId, course.id);

  await setActiveCourse(originalActiveCourseId);
  assert.equal(store.activeCourseId, originalActiveCourseId);
});
