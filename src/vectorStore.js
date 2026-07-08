import { getCourseMaterials, persistStore, store } from "./store.js";

const VECTOR_SIZE = 64;

export async function rebuildVectorIndex(courseId = store.activeCourseId) {
  const materials = getCourseMaterials(courseId);
  const chunks = materials.flatMap((material) => {
    return chunkText(material.text).map((text, index) => ({
      id: `${material.id}-chunk-${index}`,
      courseId,
      materialId: material.id,
      materialTitle: material.title,
      text,
      embedding: embedText(text)
    }));
  });

  store.vectorIndex = {
    ...(store.vectorIndex || {}),
    provider: store.agentSetup?.vectorStore || "json-local",
    embeddingModel: store.agentSetup?.embeddingModel || "local-hash-embedding",
    courses: {
      ...(store.vectorIndex?.courses || {}),
      [courseId]: {
        updatedAt: new Date().toISOString(),
        chunkCount: chunks.length,
        chunks
      }
    }
  };

  store.agentSetup = {
    ...store.agentSetup,
    checklist: {
      ...store.agentSetup.checklist,
      vectorStoreConfigured: true,
      materialsIndexed: chunks.length > 0
    },
    updatedAt: new Date().toISOString()
  };

  await persistStore();
  return getVectorIndexStatus(courseId);
}

export function searchVectorIndex(query, courseId = store.activeCourseId, topK = store.agentSetup?.retrievalTopK || 3) {
  const courseIndex = store.vectorIndex?.courses?.[courseId];

  if (!courseIndex?.chunks?.length) {
    return [];
  }

  const queryEmbedding = embedText(query);

  return courseIndex.chunks
    .map((chunk) => ({
      ...chunk,
      score: cosineSimilarity(queryEmbedding, chunk.embedding)
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

export function getVectorIndexStatus(courseId = store.activeCourseId) {
  const courseIndex = store.vectorIndex?.courses?.[courseId];

  return {
    courseId,
    provider: store.vectorIndex?.provider || store.agentSetup?.vectorStore || "json-local",
    embeddingModel: store.vectorIndex?.embeddingModel || store.agentSetup?.embeddingModel || "local-hash-embedding",
    indexed: Boolean(courseIndex?.chunkCount),
    chunkCount: courseIndex?.chunkCount || 0,
    updatedAt: courseIndex?.updatedAt || null
  };
}

function chunkText(text) {
  const words = String(text || "").split(/\s+/).filter(Boolean);
  const chunks = [];
  const size = 90;
  const overlap = 20;

  for (let index = 0; index < words.length; index += size - overlap) {
    const chunk = words.slice(index, index + size).join(" ").trim();

    if (chunk) {
      chunks.push(chunk);
    }
  }

  return chunks;
}

function embedText(text) {
  const vector = Array.from({ length: VECTOR_SIZE }, () => 0);

  String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .forEach((token) => {
      vector[hashToken(token) % VECTOR_SIZE] += 1;
    });

  const magnitude = Math.sqrt(vector.reduce((sum, value) => sum + value * value, 0)) || 1;
  return vector.map((value) => value / magnitude);
}

function hashToken(token) {
  let hash = 0;

  for (let index = 0; index < token.length; index += 1) {
    hash = (hash * 31 + token.charCodeAt(index)) >>> 0;
  }

  return hash;
}

function cosineSimilarity(a, b) {
  return a.reduce((sum, value, index) => sum + value * (b[index] || 0), 0);
}
