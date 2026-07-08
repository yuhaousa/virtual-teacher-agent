import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import { initializeStore, persistStore, store } from "../src/store.js";
import { getVectorIndexStatus, rebuildVectorIndex, searchVectorIndex } from "../src/vectorStore.js";

let originalVectorIndex;
let originalAgentSetup;

before(async () => {
  await initializeStore();
  originalVectorIndex = structuredClone(store.vectorIndex);
  originalAgentSetup = structuredClone(store.agentSetup);
});

after(async () => {
  store.vectorIndex = structuredClone(originalVectorIndex);
  store.agentSetup = structuredClone(originalAgentSetup);
  await persistStore();
});

test("rebuilds local vector index for active course materials", async () => {
  const status = await rebuildVectorIndex(store.activeCourseId);

  assert.equal(status.indexed, true);
  assert.ok(status.chunkCount > 0);
  assert.equal(store.agentSetup.checklist.vectorStoreConfigured, true);
  assert.equal(store.agentSetup.checklist.materialsIndexed, true);
});

test("searches local vector index", async () => {
  await rebuildVectorIndex(store.activeCourseId);
  const results = searchVectorIndex("plants sunlight oxygen", store.activeCourseId, 2);

  assert.ok(results.length > 0);
  assert.match(results[0].text, /plant|sunlight|oxygen/i);
  assert.equal(getVectorIndexStatus(store.activeCourseId).indexed, true);
});
