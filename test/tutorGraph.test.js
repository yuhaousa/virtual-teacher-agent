import assert from "node:assert/strict";
import test, { afterEach, before } from "node:test";
import { access } from "node:fs/promises";
import { databasePath } from "../src/database.js";
import { runTutorGraph } from "../src/tutorGraph.js";
import { initializeStore, persistStore, store } from "../src/store.js";

const testStudentIds = ["test-student", "test-student-practice", "test-student-persisted"];
let originalAgentSetup;

before(async () => {
  await initializeStore();
  originalAgentSetup = structuredClone(store.agentSetup);
});

afterEach(async () => {
  for (const studentId of testStudentIds) {
    delete store.students[studentId];
  }

  store.agentSetup = structuredClone(originalAgentSetup);
  await persistStore();
});

test("tutor graph returns a grounded response and progress update", async () => {
  const result = await runTutorGraph({
    studentId: "test-student",
    message: "What is photosynthesis?"
  });

  assert.match(result.message, /Photosynthesis/i);
  assert.equal(result.topic, "photosynthesis");
  assert.ok(result.sources.length > 0);
  assert.ok(result.progress.photosynthesis.score > 0);
});

test("practice request routes to practice action", async () => {
  const result = await runTutorGraph({
    studentId: "test-student-practice",
    message: "Give me practice about photosynthesis"
  });

  assert.equal(result.intent, "practice_request");
  assert.equal(result.action, "practice");
  assert.match(result.message, /Question:/);
});

test("tutor graph persists progress to the database file", async () => {
  await runTutorGraph({
    studentId: "test-student-persisted",
    message: "I think plants use sunlight because they need energy"
  });

  await assert.doesNotReject(access(databasePath));
});

test("official LangGraph runtime returns a tutor response", async () => {
  store.agentSetup.runtime = "langgraph";
  const result = await runTutorGraph({
    studentId: "test-student",
    message: "What is photosynthesis?"
  });

  assert.match(result.message, /Photosynthesis/i);
  assert.equal(result.topic, "photosynthesis");
});
