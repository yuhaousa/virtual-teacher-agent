import { Annotation, END, START, StateGraph } from "@langchain/langgraph";
import { getCourseMaterials, getStudent, persistStore, store } from "./store.js";
import { searchVectorIndex } from "./vectorStore.js";

const STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "but",
  "by",
  "for",
  "from",
  "how",
  "i",
  "in",
  "is",
  "it",
  "of",
  "on",
  "or",
  "the",
  "to",
  "what",
  "why",
  "with",
  "you"
]);

export async function runTutorGraph({ studentId = "student-1", message }) {
  const initialState = {
    studentId,
    message: String(message || "").trim(),
    student: null,
    strategy: null,
    retrievedMaterials: [],
    intent: "learn",
    action: "explain",
    response: "",
    topic: "general"
  };

  const state = store.agentSetup?.runtime === "langgraph"
    ? await runOfficialLangGraph(initialState)
    : await runLocalGraph(initialState);

  return formatTutorResult(state);
}

async function runLocalGraph(state) {
  await loadStudentContext(state);
  await retrieveMaterial(state);
  await detectIntent(state);
  await chooseTeachingAction(state);
  await generateTutorResponse(state);
  await updateStudentProgress(state);
  return state;
}

async function runOfficialLangGraph(initialState) {
  const graph = createTutorStateGraph();
  return graph.invoke(initialState);
}

function createTutorStateGraph() {
  const TutorState = Annotation.Root({
    studentId: Annotation(),
    message: Annotation(),
    student: Annotation(),
    strategy: Annotation(),
    retrievedMaterials: Annotation(),
    intent: Annotation(),
    action: Annotation(),
    response: Annotation(),
    topic: Annotation()
  });

  return new StateGraph(TutorState)
    .addNode("loadStudentContext", async (state) => {
      await loadStudentContext(state);
      return state;
    })
    .addNode("retrieveMaterial", async (state) => {
      await retrieveMaterial(state);
      return state;
    })
    .addNode("detectIntent", async (state) => {
      await detectIntent(state);
      return state;
    })
    .addNode("chooseTeachingAction", async (state) => {
      await chooseTeachingAction(state);
      return state;
    })
    .addNode("generateTutorResponse", async (state) => {
      await generateTutorResponse(state);
      return state;
    })
    .addNode("updateStudentProgress", async (state) => {
      await updateStudentProgress(state);
      return state;
    })
    .addEdge(START, "loadStudentContext")
    .addEdge("loadStudentContext", "retrieveMaterial")
    .addEdge("retrieveMaterial", "detectIntent")
    .addEdge("detectIntent", "chooseTeachingAction")
    .addEdge("chooseTeachingAction", "generateTutorResponse")
    .addEdge("generateTutorResponse", "updateStudentProgress")
    .addEdge("updateStudentProgress", END)
    .compile();
}

function formatTutorResult(state) {
  return {
    message: state.response,
    intent: state.intent,
    action: state.action,
    topic: state.topic,
    sources: state.retrievedMaterials.map((material) => ({
      id: material.id,
      title: material.title,
      score: material.score
    })),
    progress: state.student.mastery
  };
}

async function loadStudentContext(state) {
  state.student = await getStudent(state.studentId);
  state.strategy = store.strategy;
}

async function retrieveMaterial(state) {
  const vectorMatches = searchVectorIndex(state.message, store.activeCourseId, store.agentSetup?.retrievalTopK || 3);

  if (vectorMatches.length > 0) {
    state.retrievedMaterials = vectorMatches.map((match) => ({
      id: match.materialId,
      title: match.materialTitle,
      text: match.text,
      score: Number(match.score.toFixed(3))
    }));
    state.topic = inferTopic(state.message, state.retrievedMaterials);
    return;
  }

  const queryTerms = tokenize(state.message);

  const scored = getCourseMaterials()
    .map((material) => {
      const materialTerms = tokenize(`${material.title} ${material.text}`);
      const score = queryTerms.reduce((total, term) => {
        return total + (materialTerms.includes(term) ? 1 : 0);
      }, 0);

      return { ...material, score };
    })
    .sort((a, b) => b.score - a.score);

  state.retrievedMaterials = scored.filter((material) => material.score > 0).slice(0, 3);

  if (state.retrievedMaterials.length === 0) {
    state.retrievedMaterials = scored.slice(0, 2);
  }

  state.topic = inferTopic(state.message, state.retrievedMaterials);
}

async function detectIntent(state) {
  const message = state.message.toLowerCase();

  if (message.includes("?") || message.startsWith("what") || message.startsWith("why") || message.startsWith("how")) {
    state.intent = "question";
    return;
  }

  if (message.includes("quiz") || message.includes("practice") || message.includes("test me")) {
    state.intent = "practice_request";
    return;
  }

  if (message.includes("answer") || message.includes("because") || message.includes("i think")) {
    state.intent = "answer_attempt";
    return;
  }

  if (message.includes("confused") || message.includes("don't understand") || message.includes("dont understand")) {
    state.intent = "confusion";
    return;
  }

  state.intent = "learn";
}

async function chooseTeachingAction(state) {
  const mastery = state.student.mastery[state.topic]?.score || 0;

  if (state.intent === "practice_request") {
    state.action = "practice";
  } else if (state.intent === "answer_attempt") {
    state.action = "feedback";
  } else if (state.intent === "confusion" || mastery < 30) {
    state.action = "scaffold";
  } else {
    state.action = "explain";
  }
}

async function generateTutorResponse(state) {
  const context = buildContext(state.retrievedMaterials);
  const tone = state.strategy.tone || "friendly";
  const grade = store.course.gradeLevel || state.student.gradeLevel || "K-12";
  const prefix = tone === "encouraging" || tone === "friendly" ? "Let's work through it together." : "Here is the key idea.";

  if (state.action === "practice") {
    state.response = [
      `${prefix} I made a quick Grade ${grade} practice question about ${state.topic}.`,
      "",
      `Question: ${makeQuestion(state.topic, context)}`,
      "",
      "Try answering in one or two sentences. I will give a hint first if you need one."
    ].join("\n");
    return;
  }

  if (state.action === "feedback") {
    state.response = [
      "Good attempt. I am checking your answer against the class material.",
      "",
      makeFeedback(state.message, context),
      "",
      `Next step: explain one detail from the material that supports your answer.`
    ].join("\n");
    return;
  }

  if (state.action === "scaffold") {
    state.response = [
      `${prefix} I will make this smaller.`,
      "",
      `Big idea: ${makeSimpleExplanation(state.topic, context)}`,
      "",
      `Example: ${makeExample(state.topic)}`,
      "",
      "Your turn: what is one word or phrase from that explanation that seems most important?"
    ].join("\n");
    return;
  }

  state.response = [
    `${prefix}`,
    "",
    `For Grade ${grade}, the main idea is: ${makeSimpleExplanation(state.topic, context)}`,
    "",
    `Example: ${makeExample(state.topic)}`,
    "",
    `Check your understanding: ${makeQuestion(state.topic, context)}`
  ].join("\n");
}

async function updateStudentProgress(state) {
  const current = state.student.mastery[state.topic] || {
    score: 10,
    interactions: 0,
    lastAction: null
  };

  const increment = state.intent === "answer_attempt" ? 8 : 4;
  state.student.mastery[state.topic] = {
    score: Math.min(100, current.score + increment),
    interactions: current.interactions + 1,
    lastAction: state.action,
    updatedAt: new Date().toISOString()
  };

  state.student.messages.push({
    role: "student",
    content: state.message,
    createdAt: new Date().toISOString()
  });
  state.student.messages.push({
    role: "assistant",
    content: state.response,
    createdAt: new Date().toISOString()
  });

  await persistStore();
}

function tokenize(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((term) => term.length > 2 && !STOP_WORDS.has(term));
}

function inferTopic(message, materials) {
  const terms = tokenize(message);
  if (terms[0]) {
    return terms[0];
  }

  const firstMaterial = materials[0];
  return firstMaterial?.title?.replace(/^sample:\s*/i, "").split(/\s+/)[0]?.toLowerCase() || "general";
}

function buildContext(materials) {
  return materials
    .map((material) => `${material.title}: ${material.text}`)
    .join("\n")
    .slice(0, 1400);
}

function makeSimpleExplanation(topic, context) {
  const sentence = context
    .split(/[.!?]/)
    .map((part) => part.trim())
    .find((part) => part.toLowerCase().includes(topic.toLowerCase()));

  if (sentence) {
    return `${sentence}.`;
  }

  return `the topic connects to the material your teacher uploaded. We should define it, look at an example, and then practice using it.`;
}

function makeExample(topic) {
  return `If the topic is ${topic}, we can ask what it means, where it happens, and what evidence shows it is happening.`;
}

function makeQuestion(topic, context) {
  const lower = context.toLowerCase();

  if (lower.includes("photosynthesis")) {
    return "What three things do plants use during photosynthesis, and what do they produce?";
  }

  return `What is the most important idea about ${topic}, and what detail from the material supports it?`;
}

function makeFeedback(answer, context) {
  const answerTerms = tokenize(answer);
  const contextTerms = tokenize(context);
  const overlap = answerTerms.filter((term) => contextTerms.includes(term));

  if (overlap.length >= 2) {
    return "Your answer uses ideas from the material, which is strong. Now make it even better by adding a clear cause-and-effect word like because, so, or therefore.";
  }

  return "You are on the right path, but your answer needs more evidence from the material. Hint: look for the key process, important inputs, and final result.";
}
