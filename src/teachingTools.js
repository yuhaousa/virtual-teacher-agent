import { getCourseMaterials, persistStore, store } from "./store.js";

export async function generateTeachingResource({ type, topic = "", count = 5 }) {
  const normalizedType = String(type || "").trim();

  if (!["quiz", "notes"].includes(normalizedType)) {
    const error = new Error("Unsupported teaching tool.");
    error.statusCode = 400;
    throw error;
  }

  const resource =
    normalizedType === "quiz"
      ? buildQuizResource({ topic, count })
      : buildNotesResource({ topic });

  store.resources.unshift(resource);
  await persistStore();
  return resource;
}

function buildQuizResource({ topic, count }) {
  const source = pickSource(topic);
  const keyTerms = extractKeyTerms(source.text);
  const topicName = topic?.trim() || keyTerms[0] || source.title;
  const questionCount = clamp(Number(count) || 5, 3, 10);
  const questions = [];

  for (let index = 0; index < questionCount; index += 1) {
    const term = keyTerms[index % keyTerms.length] || topicName;
    questions.push({
      id: `q-${index + 1}`,
      prompt: makeQuizPrompt(index, term, topicName),
      type: index % 3 === 0 ? "short-answer" : "multiple-choice",
      choices: index % 3 === 0 ? [] : makeChoices(term),
      answer: makeAnswer(term, source.text),
      hint: `Look back at the part of the material that mentions ${term}.`
    });
  }

  return {
    id: `resource-${Date.now()}`,
    courseId: store.activeCourseId,
    type: "quiz",
    title: `${titleCase(topicName)} Quiz`,
    sourceMaterialId: source.id,
    createdAt: new Date().toISOString(),
    content: {
      topic: topicName,
      gradeLevel: store.course.gradeLevel,
      questions
    }
  };
}

function buildNotesResource({ topic }) {
  const source = pickSource(topic);
  const keyTerms = extractKeyTerms(source.text);
  const topicName = topic?.trim() || keyTerms[0] || source.title;
  const summaryPoints = summarizeText(source.text, 5);

  return {
    id: `resource-${Date.now()}`,
    courseId: store.activeCourseId,
    type: "notes",
    title: `${titleCase(topicName)} Teaching Notes`,
    sourceMaterialId: source.id,
    createdAt: new Date().toISOString(),
    content: {
      topic: topicName,
      gradeLevel: store.course.gradeLevel,
      objective: store.strategy.objectives,
      opening: `Start by connecting ${topicName} to a familiar example students can describe in their own words.`,
      keyPoints: summaryPoints,
      vocabulary: keyTerms.slice(0, 8),
      teachingFlow: [
        "Activate prior knowledge with a quick question.",
        "Explain the core idea using the uploaded material.",
        "Model one example aloud.",
        "Ask students to answer a short practice question.",
        "Close with one misconception check."
      ],
      checksForUnderstanding: keyTerms.slice(0, 3).map((term) => `How does ${term} connect to the main idea?`)
    }
  };
}

function pickSource(topic) {
  const materials = getCourseMaterials();
  const query = String(topic || "").toLowerCase();

  if (query) {
    const match = materials.find((material) => {
      return `${material.title} ${material.text}`.toLowerCase().includes(query);
    });

    if (match) {
      return match;
    }
  }

  return materials[0] || {
    id: "empty-material",
    title: store.course.title,
    text: `${store.course.subject} lesson material for Grade ${store.course.gradeLevel}.`
  };
}

function extractKeyTerms(text) {
  const stopWords = new Set([
    "about",
    "after",
    "also",
    "because",
    "their",
    "there",
    "these",
    "those",
    "through",
    "using",
    "while",
    "which",
    "with"
  ]);
  const counts = new Map();

  String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((word) => word.length > 4 && !stopWords.has(word))
    .forEach((word) => counts.set(word, (counts.get(word) || 0) + 1));

  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([word]) => word)
    .slice(0, 12);
}

function summarizeText(text, count) {
  const sentences = String(text || "")
    .split(/[.!?]/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 20);

  return sentences.slice(0, count).map((sentence) => `${sentence}.`);
}

function makeQuizPrompt(index, term, topic) {
  const templates = [
    `Explain the role of ${term} in ${topic}.`,
    `Which statement best describes ${term}?`,
    `What evidence from the material helps explain ${term}?`
  ];

  return templates[index % templates.length];
}

function makeChoices(term) {
  return [
    `A key idea connected to ${term}`,
    "An unrelated classroom rule",
    "A random detail with no connection",
    "A personal opinion only"
  ];
}

function makeAnswer(term, text) {
  const sentence = String(text || "")
    .split(/[.!?]/)
    .map((part) => part.trim())
    .find((part) => part.toLowerCase().includes(term));

  return sentence ? `${sentence}.` : `${term} is one of the key ideas from the uploaded material.`;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function titleCase(value) {
  return String(value || "")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`)
    .join(" ");
}
