# K-12 AI Virtual Teacher MVP

This is a dependency-light MVP for an AI virtual teacher platform.

It includes:

- Teacher workspace for uploading learning material as text.
- Course management for adding courses and linking uploaded materials to the active course.
- File uploads for PDF, Word `.docx`, TXT, Markdown, and CSV materials.
- Teacher strategy controls for grade, subject, objectives, tone, pacing, and assessment style.
- Support Admin workspace for LangGraph agent setup configuration and readiness checks.
- Student chat interface with personalized tutoring.
- A LangGraph-inspired tutor graph implemented as explicit backend nodes.
- File-backed JSON database for saving teacher materials, strategy, and student progress.

## Run

```bash
npm start
```

Then open:

```text
http://localhost:3000
```

## Current Architecture

```text
Browser UI
  -> Teacher workspace
  -> Student tutor chat

Node API
  -> Course/material/strategy endpoints
  -> Tutor chat endpoint

Tutor Graph
  -> loadStudentContext
  -> retrieveMaterial
  -> detectIntent
  -> chooseTeachingAction
  -> generateTutorResponse
  -> updateStudentProgress
```

The current graph is deterministic and local. The next production step is to replace selected graph nodes with LangGraph + LLM calls, and replace in-memory retrieval with embeddings and a vector store.

## LangGraph Runtime

The official JavaScript LangGraph package is installed:

```text
@langchain/langgraph
@langchain/core
@langchain/openai
@langchain/community
chromadb
```

When Support Admin sets the runtime to `langgraph`, the student tutor flow runs through a LangGraph `StateGraph`. The graph currently uses local deterministic node logic; the next upgrade is to replace the response generation and retrieval nodes with real LLM and vector-store calls.

## Vector Store

Support Admin can rebuild the active course vector index from the app UI. The MVP uses a local JSON vector index saved in `data/database.json`, while ChromaDB and OpenAI embedding dependencies are installed for the next production RAG step.

Useful endpoints:

```text
POST /api/admin/vector-index/rebuild
POST /api/admin/vector-index/search
```

## Database

Saved app data is stored here:

```text
data/database.json
```

The server loads this file on startup and saves it whenever a teacher uploads material, updates strategy, or a student completes a tutor interaction.

The Support Admin role also saves LangGraph setup settings in the `agentSetup` section of this file.
