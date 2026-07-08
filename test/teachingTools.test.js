import assert from "node:assert/strict";
import test, { afterEach, before } from "node:test";
import { generateTeachingResource } from "../src/teachingTools.js";
import { initializeStore, persistStore, store } from "../src/store.js";

let originalResources = [];

before(async () => {
  await initializeStore();
  originalResources = structuredClone(store.resources || []);
});

afterEach(async () => {
  store.resources = structuredClone(originalResources);
  await persistStore();
});

test("generates and stores a quiz resource", async () => {
  const resource = await generateTeachingResource({
    type: "quiz",
    topic: "photosynthesis",
    count: 4
  });

  assert.equal(resource.type, "quiz");
  assert.equal(resource.content.questions.length, 4);
  assert.ok(store.resources.some((item) => item.title.includes("Quiz")));
});

test("generates and stores teaching notes", async () => {
  const resource = await generateTeachingResource({
    type: "notes",
    topic: "photosynthesis"
  });

  assert.equal(resource.type, "notes");
  assert.ok(resource.content.keyPoints.length > 0);
  assert.ok(resource.content.teachingFlow.length > 0);
});
