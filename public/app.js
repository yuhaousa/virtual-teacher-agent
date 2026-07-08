const state = {
  course: null,
  courses: [],
  activeCourseId: null,
  strategy: null,
  materials: [],
  resources: [],
  agentSetup: null,
  vectorIndex: null,
  student: null,
  latestSources: [],
  role: null
};

const elements = {
  portalScreen: document.querySelector("#portal-screen"),
  appShell: document.querySelector("#app-shell"),
  teacherView: document.querySelector("#teacher-view"),
  studentView: document.querySelector("#student-view"),
  adminView: document.querySelector("#admin-view"),
  teacherLogin: document.querySelector("#teacher-login"),
  studentLogin: document.querySelector("#student-login"),
  adminLogin: document.querySelector("#admin-login"),
  logoutButtons: document.querySelectorAll("[data-logout]"),
  teacherNavItems: document.querySelectorAll("[data-teacher-section]"),
  teacherPanels: document.querySelectorAll("[data-section-panel]"),
  teacherSectionTitle: document.querySelector("#teacher-section-title"),
  teacherMetricSubject: document.querySelector("#teacher-metric-subject"),
  teacherMetricMaterials: document.querySelector("#teacher-metric-materials"),
  teacherMetricGrade: document.querySelector("#teacher-metric-grade"),
  teacherMetricTone: document.querySelector("#teacher-metric-tone"),
  teacherCourseName: document.querySelector("#teacher-course-name"),
  overviewMaterialsText: document.querySelector("#overview-materials-text"),
  courseForm: document.querySelector("#course-form"),
  coursesList: document.querySelector("#courses-list"),
  courseCount: document.querySelector("#course-count"),
  materialCourseId: document.querySelector("#material-course-id"),
  toolForms: document.querySelectorAll("[data-tool-form]"),
  toolLaunchers: document.querySelectorAll("[data-tool-open]"),
  toolDetails: document.querySelectorAll("[data-tool-detail]"),
  toolsHub: document.querySelector("#tools-hub"),
  toolsBackButtons: document.querySelectorAll("[data-tools-back]"),
  toolStatus: document.querySelector("#tool-status"),
  resourcesList: document.querySelector("#resources-list"),
  resourceCount: document.querySelector("#resource-count"),
  strategyForm: document.querySelector("#strategy-form"),
  strategyStatus: document.querySelector("#strategy-status"),
  materialForm: document.querySelector("#material-form"),
  materialFile: document.querySelector("#material-file"),
  materialText: document.querySelector("#material-text"),
  materialsList: document.querySelector("#materials-list"),
  materialCount: document.querySelector("#material-count"),
  chatForm: document.querySelector("#chat-form"),
  chatInput: document.querySelector("#chat-input"),
  chatLog: document.querySelector("#chat-log"),
  progressList: document.querySelector("#progress-list"),
  sourcesList: document.querySelector("#sources-list"),
  strategyPreview: document.querySelector("#strategy-preview"),
  courseTitle: document.querySelector("#course-title"),
  metricSubject: document.querySelector("#metric-subject"),
  metricGrade: document.querySelector("#metric-grade"),
  agentSetupForm: document.querySelector("#agent-setup-form"),
  agentChecklistForm: document.querySelector("#agent-checklist-form"),
  agentSetupStatus: document.querySelector("#agent-setup-status"),
  agentReadinessScore: document.querySelector("#agent-readiness-score"),
  adminRuntimeMetric: document.querySelector("#admin-runtime-metric"),
  adminStatusMetric: document.querySelector("#admin-status-metric"),
  vectorIndexStatus: document.querySelector("#vector-index-status"),
  vectorProviderText: document.querySelector("#vector-provider-text"),
  vectorChunkText: document.querySelector("#vector-chunk-text"),
  rebuildVectorIndex: document.querySelector("#rebuild-vector-index")
};

init();

async function init() {
  const bootstrap = await api("/api/bootstrap");
  Object.assign(state, bootstrap);
  state.role = sessionStorage.getItem("virtualTeacherRole");
  hydrateForms();
  render();
  applyRole();
  addMessage("assistant", "Hi, I am your AI teacher. Ask me about the uploaded lesson, or type “practice” when you want a question.");
}

elements.teacherLogin.addEventListener("click", () => {
  loginAs("teacher");
});

elements.studentLogin.addEventListener("click", () => {
  loginAs("student");
});

elements.adminLogin.addEventListener("click", () => {
  loginAs("admin");
});

elements.logoutButtons.forEach((button) => {
  button.addEventListener("click", () => {
    state.role = null;
    sessionStorage.removeItem("virtualTeacherRole");
    applyRole();
  });
});

elements.agentSetupForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  elements.agentSetupStatus.textContent = "Saving";
  await saveAgentSetup();
});

elements.agentChecklistForm.addEventListener("change", async () => {
  elements.agentSetupStatus.textContent = "Saving";
  await saveAgentSetup();
});

elements.rebuildVectorIndex.addEventListener("click", async () => {
  elements.vectorIndexStatus.textContent = "Indexing";

  try {
    const result = await api("/api/admin/vector-index/rebuild", {
      method: "POST",
      body: JSON.stringify({ courseId: state.activeCourseId })
    });
    state.vectorIndex = result.vectorIndex;
    state.agentSetup = result.agentSetup;
    hydrateAgentSetupForm();
    renderAgentSetup();
  } catch (error) {
    elements.vectorIndexStatus.textContent = "Failed";
  }
});

elements.courseForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = new FormData(elements.courseForm);
  const payload = Object.fromEntries(form.entries());

  if (!payload.title?.trim()) {
    document.querySelector("#course-title-input").focus();
    return;
  }

  const result = await api("/api/courses", {
    method: "POST",
    body: JSON.stringify(payload)
  });

  state.course = result.course;
  state.courses = result.courses;
  state.activeCourseId = result.activeCourseId;
  state.materials = result.materials;
  state.resources = [];
  elements.courseForm.reset();
  hydrateForms();
  render();
});

elements.coursesList.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-course-select]");
  if (!button) {
    return;
  }

  const result = await api("/api/courses/active", {
    method: "POST",
    body: JSON.stringify({ courseId: button.dataset.courseSelect })
  });

  state.course = result.course;
  state.courses = result.courses;
  state.activeCourseId = result.activeCourseId;
  state.materials = result.materials;
  state.resources = result.resources;
  hydrateForms();
  render();
});

elements.teacherNavItems.forEach((button) => {
  button.addEventListener("click", () => {
    showTeacherSection(button.dataset.teacherSection);
    if (button.dataset.teacherSection === "tools") {
      showToolsHub();
    }
  });
});

elements.toolLaunchers.forEach((button) => {
  button.addEventListener("click", () => {
    showToolDetail(button.dataset.toolOpen);
  });
});

elements.toolsBackButtons.forEach((button) => {
  button.addEventListener("click", showToolsHub);
});

elements.toolForms.forEach((form) => {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    elements.toolStatus.textContent = "Generating";

    const formData = new FormData(form);
    const payload = {
      type: form.dataset.toolForm,
      topic: formData.get("topic"),
      count: formData.get("count")
    };

    try {
      const result = await api("/api/tools/generate", {
        method: "POST",
        body: JSON.stringify(payload)
      });
      state.resources = result.resources;
      elements.toolStatus.textContent = "Saved";
      renderResources();
    } catch (error) {
      elements.toolStatus.textContent = "Failed";
    }
  });
});

elements.strategyForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  elements.strategyStatus.textContent = "Saving";

  const form = new FormData(elements.strategyForm);
  const payload = Object.fromEntries(form.entries());
  const result = await api("/api/strategy", {
    method: "POST",
    body: JSON.stringify(payload)
  });

  state.course = result.course;
  state.strategy = result.strategy;
  elements.strategyStatus.textContent = "Saved";
  render();
});

elements.materialFile.addEventListener("change", async () => {
  const [file] = elements.materialFile.files;
  if (!file) {
    return;
  }

  if (isBrowserReadableTextFile(file.name)) {
    elements.materialText.value = await file.text();
  } else {
    elements.materialText.value = `Ready to upload ${file.name}. The server will extract the text.`;
  }

  if (!document.querySelector("#material-title").value) {
    document.querySelector("#material-title").value = file.name.replace(/\.[^.]+$/, "");
  }
});

elements.materialForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const form = new FormData(elements.materialForm);
  const file = elements.materialFile.files[0];
  const text = form.get("text");

  if (!file && !String(text || "").trim()) {
    elements.materialText.focus();
    return;
  }

  const result = await api("/api/materials", {
    method: "POST",
    body: form
  });

  state.materials = result.materials;
  state.courses = result.courses;
  elements.materialForm.reset();
  render();
});

elements.chatForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const message = elements.chatInput.value.trim();

  if (!message) {
    return;
  }

  elements.chatInput.value = "";
  addMessage("student", message);
  const thinking = addMessage("assistant", "Thinking through the lesson material...");

  try {
    const result = await api("/api/tutor/chat", {
      method: "POST",
      body: JSON.stringify({
        studentId: state.student?.id || "student-1",
        message
      })
    });

    thinking.remove();
    state.student.mastery = result.progress;
    state.latestSources = result.sources;
    addMessage("assistant", result.message, `${result.action} · ${result.intent}`);
    renderProgress();
    renderSources();
  } catch (error) {
    thinking.remove();
    addMessage("assistant", "I could not process that message. Please try again.");
  }
});

function hydrateForms() {
  document.querySelector("#subject").value = state.course.subject || "";
  document.querySelector("#gradeLevel").value = state.course.gradeLevel || "";
  document.querySelector("#tone").value = state.strategy.tone || "friendly";
  document.querySelector("#pacing").value = state.strategy.pacing || "balanced";
  document.querySelector("#objectives").value = state.strategy.objectives || "";
  document.querySelector("#teachingMethod").value = state.strategy.teachingMethod || "";
  elements.materialCourseId.value = state.activeCourseId || state.course?.id || "";
  hydrateAgentSetupForm();
}

function render() {
  elements.courseTitle.textContent = state.course.title;
  elements.metricSubject.textContent = state.course.subject;
  elements.metricGrade.textContent = state.course.gradeLevel;
  elements.teacherCourseName.textContent = state.course.title;
  elements.teacherMetricSubject.textContent = state.course.subject;
  elements.teacherMetricGrade.textContent = state.course.gradeLevel;
  elements.teacherMetricTone.textContent = titleCase(state.strategy.tone || "friendly");
  elements.teacherMetricMaterials.textContent = String(state.materials.length);
  elements.overviewMaterialsText.textContent =
    state.materials.length === 1
      ? "1 material is available to the student tutor."
      : `${state.materials.length} materials are available to the student tutor.`;
  elements.strategyPreview.textContent = `${state.strategy.teachingMethod} Tone: ${state.strategy.tone}. Pacing: ${state.strategy.pacing}.`;
  renderAgentSetup();
  renderCourses();
  renderMaterials();
  renderResources();
  renderProgress();
  renderSources();
}

function loginAs(role) {
  state.role = role;
  sessionStorage.setItem("virtualTeacherRole", role);
  applyRole();
}

function applyRole() {
  const hasRole = state.role === "teacher" || state.role === "student" || state.role === "admin";
  elements.portalScreen.classList.toggle("is-hidden", hasRole);
  elements.appShell.classList.toggle("is-hidden", !hasRole);
  elements.teacherView.classList.toggle("is-hidden", state.role !== "teacher");
  elements.studentView.classList.toggle("is-hidden", state.role !== "student");
  elements.adminView.classList.toggle("is-hidden", state.role !== "admin");
  elements.appShell.classList.toggle("teacher-mode", state.role === "teacher");
  elements.appShell.classList.toggle("student-mode", state.role === "student");
  elements.appShell.classList.toggle("admin-mode", state.role === "admin");

  if (state.role === "teacher") {
    const activeNav = document.querySelector(".nav-item.is-active");
    activeNav?.focus();
  }

  if (state.role === "student") {
    elements.chatInput.focus();
  }

  if (state.role === "admin") {
    document.querySelector("#agent-runtime")?.focus();
  }
}

async function saveAgentSetup() {
  const setupForm = new FormData(elements.agentSetupForm);
  const checklistForm = new FormData(elements.agentChecklistForm);
  const checklist = {};

  elements.agentChecklistForm.querySelectorAll("input[type='checkbox']").forEach((checkbox) => {
    checklist[checkbox.name] = checklistForm.has(checkbox.name);
  });

  const payload = {
    ...Object.fromEntries(setupForm.entries()),
    checklist
  };

  try {
    const result = await api("/api/admin/agent-setup", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    state.agentSetup = result.agentSetup;
    elements.agentSetupStatus.textContent = "Saved";
    renderAgentSetup();
  } catch (error) {
    elements.agentSetupStatus.textContent = "Failed";
  }
}

function hydrateAgentSetupForm() {
  if (!state.agentSetup) {
    return;
  }

  document.querySelector("#agent-runtime").value = state.agentSetup.runtime || "local-graph";
  document.querySelector("#agent-package").value = state.agentSetup.packageName || "";
  document.querySelector("#agent-provider").value = state.agentSetup.provider || "openai";
  document.querySelector("#agent-model").value = state.agentSetup.model || "";
  document.querySelector("#agent-embedding-model").value = state.agentSetup.embeddingModel || "";
  document.querySelector("#agent-vector-store").value = state.agentSetup.vectorStore || "json-local";
  document.querySelector("#agent-retrieval-top-k").value = state.agentSetup.retrievalTopK || 3;
  document.querySelector("#agent-status").value = state.agentSetup.status || "draft";
  document.querySelector("#agent-notes").value = state.agentSetup.notes || "";

  elements.agentChecklistForm.querySelectorAll("input[type='checkbox']").forEach((checkbox) => {
    checkbox.checked = Boolean(state.agentSetup.checklist?.[checkbox.name]);
  });
}

function renderAgentSetup() {
  if (!state.agentSetup) {
    return;
  }

  const checklistValues = Object.values(state.agentSetup.checklist || {});
  const completed = checklistValues.filter(Boolean).length;
  const score = checklistValues.length ? Math.round((completed / checklistValues.length) * 100) : 0;

  elements.adminRuntimeMetric.textContent = state.agentSetup.runtime === "langgraph" ? "LangGraph" : "Local";
  elements.adminStatusMetric.textContent = titleCase(String(state.agentSetup.status || "draft").replaceAll("-", " "));
  elements.agentReadinessScore.textContent = `${score}%`;
  renderVectorIndex();
}

function renderVectorIndex() {
  if (!state.vectorIndex) {
    return;
  }

  elements.vectorIndexStatus.textContent = state.vectorIndex.indexed ? "Indexed" : "Not indexed";
  elements.vectorProviderText.textContent = `${state.vectorIndex.provider} · ${state.vectorIndex.embeddingModel}`;
  elements.vectorChunkText.textContent = `${state.vectorIndex.chunkCount} chunk${state.vectorIndex.chunkCount === 1 ? "" : "s"}`;
}

function showTeacherSection(section) {
  const target = section || "overview";
  const title = Array.from(elements.teacherNavItems)
    .find((button) => button.dataset.teacherSection === target)
    ?.querySelector("span:last-child")
    ?.textContent || "Overview";

  elements.teacherSectionTitle.textContent = title;

  elements.teacherNavItems.forEach((button) => {
    button.classList.toggle("is-active", button.dataset.teacherSection === target);
  });

  elements.teacherPanels.forEach((panel) => {
    panel.classList.toggle("is-hidden", panel.dataset.sectionPanel !== target);
  });
}

function showToolDetail(toolName) {
  elements.toolsHub.classList.add("is-hidden");

  elements.toolDetails.forEach((detail) => {
    const isActive = detail.dataset.toolDetail === toolName;
    detail.classList.toggle("is-hidden", !isActive);

    if (isActive) {
      detail.querySelector("input")?.focus();
    }
  });
}

function showToolsHub() {
  elements.toolsHub.classList.remove("is-hidden");
  elements.toolDetails.forEach((detail) => detail.classList.add("is-hidden"));
}

function renderMaterials() {
  elements.materialCount.textContent = String(state.materials.length);
  elements.materialsList.innerHTML = state.materials
    .map((material) => {
      return `
        <article class="material-card">
          <strong>${escapeHtml(material.title)}</strong>
          <p>${escapeHtml(material.text)}</p>
        </article>
      `;
    })
    .join("");
}

function renderCourses() {
  const courses = state.courses || [];
  elements.courseCount.textContent = String(courses.length);

  if (courses.length === 0) {
    elements.coursesList.innerHTML = `<p class="message-meta">No courses yet.</p>`;
    return;
  }

  elements.coursesList.innerHTML = courses
    .map((course) => {
      const isActive = course.id === state.activeCourseId;
      const materialCount = Number(course.materialCount || 0);
      return `
        <article class="course-card ${isActive ? "is-active" : ""}">
          <div>
            <span>${escapeHtml(course.subject)} · Grade ${escapeHtml(course.gradeLevel)}</span>
            <strong>${escapeHtml(course.title)}</strong>
            <p>${materialCount} material${materialCount === 1 ? "" : "s"} in active view</p>
          </div>
          <button class="ghost-button" type="button" data-course-select="${escapeHtml(course.id)}">
            ${isActive ? "Selected" : "Select"}
          </button>
        </article>
      `;
    })
    .join("");
}

function renderResources() {
  const resources = state.resources || [];
  elements.resourceCount.textContent = String(resources.length);

  if (resources.length === 0) {
    elements.resourcesList.innerHTML = `<p class="message-meta">Generated quizzes and teaching notes will appear here.</p>`;
    return;
  }

  elements.resourcesList.innerHTML = resources
    .map((resource) => {
      return `
        <article class="resource-card">
          <header>
            <div>
              <span>${escapeHtml(resource.type)}</span>
              <strong>${escapeHtml(resource.title)}</strong>
            </div>
            <small>${new Date(resource.createdAt).toLocaleString()}</small>
          </header>
          ${renderResourceBody(resource)}
        </article>
      `;
    })
    .join("");
}

function renderResourceBody(resource) {
  if (resource.type === "quiz") {
    return `
      <ol class="resource-list">
        ${resource.content.questions
          .map((question) => {
            return `<li>
              <strong>${escapeHtml(question.prompt)}</strong>
              ${question.choices.length ? `<p>${question.choices.map(escapeHtml).join(" | ")}</p>` : ""}
              <p>Answer: ${escapeHtml(question.answer)}</p>
            </li>`;
          })
          .join("")}
      </ol>
    `;
  }

  return `
    <div class="resource-notes">
      <p><strong>Objective:</strong> ${escapeHtml(resource.content.objective)}</p>
      <p><strong>Opening:</strong> ${escapeHtml(resource.content.opening)}</p>
      <p><strong>Key points:</strong></p>
      <ul>${resource.content.keyPoints.map((point) => `<li>${escapeHtml(point)}</li>`).join("")}</ul>
      <p><strong>Vocabulary:</strong> ${resource.content.vocabulary.map(escapeHtml).join(", ")}</p>
    </div>
  `;
}

function renderProgress() {
  const mastery = state.student?.mastery || {};
  const entries = Object.entries(mastery);

  if (entries.length === 0) {
    elements.progressList.innerHTML = `<p class="message-meta">No learning progress yet.</p>`;
    return;
  }

  elements.progressList.innerHTML = entries
    .map(([topic, item]) => {
      const score = Math.round(item.score || 0);
      return `
        <div class="progress-item">
          <header>
            <span>${escapeHtml(topic)}</span>
            <span>${score}%</span>
          </header>
          <div class="progress-track">
            <div class="progress-fill" style="width: ${score}%"></div>
          </div>
        </div>
      `;
    })
    .join("");
}

function renderSources() {
  if (!state.latestSources.length) {
    elements.sourcesList.innerHTML = `<p class="message-meta">Sources will appear after a tutor response.</p>`;
    return;
  }

  elements.sourcesList.innerHTML = state.latestSources
    .map((source) => `<div class="source-chip">${escapeHtml(source.title)}</div>`)
    .join("");
}

function addMessage(role, content, meta = role === "assistant" ? "AI Teacher" : "Student") {
  const article = document.createElement("article");
  article.className = `message ${role}`;

  const metaElement = document.createElement("span");
  metaElement.className = "message-meta";
  metaElement.textContent = meta;

  const contentElement = document.createElement("div");
  contentElement.textContent = content;

  article.append(metaElement, contentElement);
  elements.chatLog.append(article);
  elements.chatLog.scrollTop = elements.chatLog.scrollHeight;

  return article;
}

async function api(path, options = {}) {
  const isFormData = options.body instanceof FormData;
  const response = await fetch(path, {
    headers: isFormData
      ? options.headers || {}
      : {
          "content-type": "application/json",
          ...(options.headers || {})
        },
    ...options
  });

  if (!response.ok) {
    throw new Error(`API request failed: ${response.status}`);
  }

  return response.json();
}

function isBrowserReadableTextFile(filename) {
  return /\.(txt|md|markdown|csv)$/i.test(filename || "");
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function titleCase(value) {
  return String(value || "")
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`)
    .join(" ");
}
