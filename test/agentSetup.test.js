import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import { initializeStore, persistStore, store, updateAgentSetup } from "../src/store.js";

let originalAgentSetup;

before(async () => {
  await initializeStore();
  originalAgentSetup = structuredClone(store.agentSetup);
});

after(async () => {
  store.agentSetup = structuredClone(originalAgentSetup);
  await persistStore();
});

test("updates agent setup and checklist", async () => {
  const result = await updateAgentSetup({
    runtime: "langgraph",
    provider: "openai",
    retrievalTopK: "5",
    checklist: {
      langGraphInstalled: true,
      llmConfigured: true
    }
  });

  assert.equal(result.runtime, "langgraph");
  assert.equal(result.retrievalTopK, 5);
  assert.equal(result.checklist.langGraphInstalled, true);
  assert.equal(result.checklist.llmConfigured, true);
  assert.equal(result.checklist.vectorStoreConfigured, originalAgentSetup.checklist.vectorStoreConfigured);
});
