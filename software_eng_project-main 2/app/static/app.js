/* ══════════════════════════════════════════════════════════════
   FinReq Studio — app.js
   All original logic preserved; reformatted for readability.
   ══════════════════════════════════════════════════════════════ */

let projectId = null;
let questionIndex = 0;
let askedQuestionKeys = new Set();
const interviewAnswers = {};

const $ = (selector) => document.querySelector(selector);

const escapeHtml = (value) =>
  String(value ?? "").replace(
    /[&<>'"]/g,
    (char) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        "'": "&#39;",
        '"': "&quot;",
      }[char])
  );

const INTERVIEW_QUESTION_LIMIT = 8;

// ── Helpers ────────────────────────────────────────────────────────

function toast(message) {
  const node = $("#toast");
  node.textContent = message;
  node.classList.add("show");
  setTimeout(() => node.classList.remove("show"), 3200);
}

async function request(url, options = {}) {
  const response = await fetch(url, options);
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.detail || "Request failed");
  }
  return response.json();
}

// ── Step indicator helper ──────────────────────────────────────────

function setActiveStep(stepNumber) {
  document.querySelectorAll(".step").forEach((el) => {
    const n = parseInt(el.dataset.step, 10);
    el.classList.remove("active", "done");
    if (n === stepNumber) el.classList.add("active");
    else if (n < stepNumber) el.classList.add("done");
  });
}

// ── Interview progress bar helper ─────────────────────────────────

function updateProgressBar() {
  const fill = $("#interviewProgressFill");
  if (!fill) return;
  const pct = Math.min(
    100,
    Math.round((questionIndex / INTERVIEW_QUESTION_LIMIT) * 100)
  );
  fill.style.width = pct + "%";
}

// ── Upload zone drag-over styling ─────────────────────────────────

(function initUploadZone() {
  const zone = $("#uploadZone");
  if (!zone) return;
  zone.addEventListener("dragover", (e) => {
    e.preventDefault();
    zone.classList.add("drag-over");
  });
  zone.addEventListener("dragleave", () => zone.classList.remove("drag-over"));
  zone.addEventListener("drop", (e) => {
    e.preventDefault();
    zone.classList.remove("drag-over");
  });
})();

// ── Display: documents ─────────────────────────────────────────────

function displayDocuments(documents) {
  $("#documentList").innerHTML = documents
    .map(
      (doc) =>
        `<div class="doc-row">
          <strong>${escapeHtml(doc.name)}</strong>
          <small>
            ${escapeHtml(doc.source_type || "Project source")}
            &middot; ${doc.chunks} evidence section(s)${
              doc.version ? ` &middot; ${escapeHtml(doc.version)}` : ""
            }
          </small>
        </div>`
    )
    .join("");

  $("#documentsPanel").classList.remove("is-hidden");
  setActiveStep(2);
}

// ── Display: requirements ──────────────────────────────────────────

function displayRequirements(project) {
  const list = $("#requirementsList");

  list.innerHTML = project.requirements
    .map(
      (req) =>
        `<article class="requirement" id="req-${escapeHtml(req.id)}">
          <div class="requirement-head">
            <div class="requirement-head-left">
              <span class="req-id">${escapeHtml(req.id)}</span>
              <h3>${escapeHtml(req.statement)}</h3>
              <div class="tags">
                ${req.categories
                  .map(
                    (cat) =>
                      `<span class="tag">${escapeHtml(cat)}</span>`
                  )
                  .join("")}
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:10px;flex-shrink:0;">
              <select
                class="status"
                data-id="${escapeHtml(req.id)}"
                aria-label="Approval status for ${escapeHtml(req.id)}"
              >
                ${["Draft", "Needs review", "Approved", "Rejected"]
                  .map(
                    (s) =>
                      `<option ${
                        req.approval_status === s ? "selected" : ""
                      }>${s}</option>`
                  )
                  .join("")}
              </select>
              <svg class="accordion-chevron" xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <path fill-rule="evenodd"
                  d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938
                     a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08
                     0l-4.25-4.5a.75.75 0 01.02-1.06z"
                  clip-rule="evenodd"/>
              </svg>
            </div>
          </div>

          <div class="requirement-body is-hidden">
            <div class="requirement-grid">
              <div>
                <span class="field-label">Business justification</span>
                <p>${escapeHtml(req.business_justification)}</p>
              </div>
              <div>
                <span class="field-label">Confidence / risk</span>
                <p>
                  ${Math.round(req.confidence * 100)}% confidence
                  &middot; ${escapeHtml(req.risk_level)} risk
                  &middot; ${escapeHtml(req.priority)}
                </p>
              </div>
              <div>
                <span class="field-label">Acceptance criteria</span>
                <p>${req.acceptance_criteria.map(escapeHtml).join("<br>")}</p>
              </div>
              <div>
                <span class="field-label">Reasoning</span>
                <p>${escapeHtml(req.reasoning)}</p>
              </div>
            </div>

            ${
              req.compliance_mappings?.length
                ? `<div class="evidence">
                    <span class="field-label">Reviewable RBI control suggestions</span>
                    <p>${req.compliance_mappings
                      .map(
                        (m) =>
                          `${escapeHtml(m.control_id)} &middot; ${escapeHtml(m.rationale)}`
                      )
                      .join("<br>")}</p>
                  </div>`
                : ""
            }

            ${req.evidence
              .map(
                (ev) =>
                  `<div class="evidence">
                    <span class="field-label">
                      Evidence &middot; ${escapeHtml(ev.document_name)}
                      / ${escapeHtml(ev.chunk_id)}
                      ${ev.source_version ? ` &middot; ${escapeHtml(ev.source_version)}` : ""}
                    </span>
                    <p>
                      ${escapeHtml(ev.excerpt)}
                      ${
                        ev.source_url
                          ? ` <a href="${escapeHtml(ev.source_url)}"
                                target="_blank" rel="noopener">Official source</a>`
                          : ""
                      }
                    </p>
                  </div>`
              )
              .join("")}
          </div>
        </article>`
    )
    .join("");

  $("#requirementCount").textContent = `${project.requirements.length} draft(s) · ${
    project.risks?.length || 0
  } reviewable risk(s)`;

  $("#requirementsPanel").classList.remove("is-hidden");
  setActiveStep(3);

  // ── Accordion toggle ──────────────────────────────────────────────
  list.querySelectorAll(".requirement-head").forEach((head) => {
    head.addEventListener("click", (e) => {
      // Don't toggle when interacting with the select
      if (e.target.closest("select")) return;
      const article = head.closest(".requirement");
      const body = article.querySelector(".requirement-body");
      const isOpen = article.classList.toggle("open");
      body.classList.toggle("is-hidden", !isOpen);
    });
  });

  // ── Status change handler ─────────────────────────────────────────
  list.querySelectorAll("select").forEach((select) => {
    select.addEventListener("change", async () => {
      const data = new FormData();
      data.append("status", select.value);
      try {
        await request(
          `/api/projects/${projectId}/requirements/${select.dataset.id}/approval`,
          { method: "POST", body: data }
        );
        toast("Approval status recorded in audit trail.");
      } catch (error) {
        toast(error.message);
      }
    });
  });
}

// ── Display: issues ────────────────────────────────────────────────

function displayIssues(issues, questions = []) {
  // Helper: map severity text to CSS class
  function severityClass(raw) {
    const val = (raw || "").toLowerCase();
    if (val.includes("critical")) return "severity-critical";
    if (val.includes("major"))    return "severity-major";
    if (val.includes("minor"))    return "severity-minor";
    return "";
  }

  const issueHtml = issues.length
    ? issues
        .map(
          (issue) =>
            `<article class="issue">
              <div>
                <span class="severity ${severityClass(issue.severity)}">
                  ${escapeHtml(issue.severity)}
                </span>
                <p class="muted">${escapeHtml(issue.check)}</p>
              </div>
              <div>
                <strong>${escapeHtml(issue.requirement_id || "Project")}</strong>
                <p>${escapeHtml(issue.message)}</p>
                <p class="recommendation">${escapeHtml(issue.recommendation)}</p>
              </div>
            </article>`
        )
        .join("")
    : `<p class="muted">No rule-based issues found. Human review is still required.</p>`;

  const clarHtml = questions.length
    ? `<div class="clarification-queue">
        <p class="eyebrow">Clarification queue</p>
        ${questions.map((q) => `<p>${escapeHtml(q)}</p>`).join("")}
      </div>`
    : "";

  $("#issuesList").innerHTML = issueHtml + clarHtml;
  $("#issueCount").textContent = `${issues.length} issue(s)`;
  $("#qualityPanel").classList.remove("is-hidden");
}

// ── Display: SDLC ──────────────────────────────────────────────────

function displaySdlc(sdlc) {
  $("#sdlcResult").innerHTML = `
    <div class="sdlc-overview">
      <div>
        <p class="eyebrow">Recommended model</p>
        <h3>${escapeHtml(sdlc.recommended_sdlc)}</h3>
        <p>${escapeHtml(sdlc.justification)}</p>
      </div>
      <div class="rankings">
        ${sdlc.options
          .map(
            (opt) =>
              `<div class="ranking">
                <span>${escapeHtml(opt.name)}</span>
                <div class="bar"><span style="width:${opt.score}%"></span></div>
                <strong>${opt.score}%</strong>
              </div>`
          )
          .join("")}
      </div>
    </div>

    <div class="srs-export">
      <div>
        <strong>IEEE 830-1998 SRS</strong>
        <p>Generate a Word document from the saved requirements and selected SDLC.</p>
      </div>
      <button id="generateSrs" type="button">Generate SRS</button>
    </div>

    <div class="workflow">
      <p class="eyebrow">SDLC decision factors</p>
      <div class="factor-grid">
        ${sdlc.factors
          .map(
            (f) =>
              `<div class="factor">
                <h4>${escapeHtml(f.name)}</h4>
                <strong>${escapeHtml(f.value)}</strong>
                <p>${escapeHtml(f.rationale)}</p>
                ${
                  f.requirement_ids.length
                    ? `<small>Linked: ${escapeHtml(f.requirement_ids.join(", "))}</small>`
                    : ""
                }
              </div>`
          )
          .join("")}
      </div>
    </div>

    <div class="workflow">
      <p class="eyebrow">Project-specific workflow</p>
      <div class="workflow-grid">
        ${sdlc.workflow
          .map(
            (phase) =>
              `<div class="phase">
                <h4>${escapeHtml(phase.phase)}</h4>
                <p>${escapeHtml(phase.activities.join(" · "))}</p>
                <p><strong>Gate:</strong> ${escapeHtml(phase.gate)}</p>
              </div>`
          )
          .join("")}
      </div>
    </div>`;

  setActiveStep(4);

  $("#generateSrs").addEventListener("click", async () => {
    const button = $("#generateSrs");
    button.disabled = true;
    try {
      const result = await request(`/api/projects/${projectId}/srs`, {
        method: "POST",
      });
      window.location.assign(result.download_url);
    } catch (error) {
      toast(error.message);
    } finally {
      button.disabled = false;
    }
  });
}

// ── Interview logic ────────────────────────────────────────────────

let currentQuestion = null;

function renderQuestion() {
  if (!currentQuestion) {
    $("#interviewSession").classList.add("is-hidden");
    $("#interviewComplete").classList.remove("is-hidden");
    $("#interviewSummary").textContent = `All project prompts are complete. ${
      Object.keys(interviewAnswers).length
    } responses are ready for requirement and SDLC analysis.`;
    updateProgressBar();
    return;
  }

  $("#questionProgress").textContent = `Question ${questionIndex + 1} of ${INTERVIEW_QUESTION_LIMIT}`;
  $("#answerCount").textContent = `${Object.keys(interviewAnswers).length} answers saved`;
  $("#questionTopic").textContent = currentQuestion.topic;
  $("#interviewQuestion").textContent = currentQuestion.prompt;
  $("#interviewAnswer").value = interviewAnswers[currentQuestion.key] || "";
  $("#interviewAnswer").focus();
  updateProgressBar();
}

function setInterviewLoading(isLoading) {
  $("#continueInterview").disabled = isLoading;
  $("#skipInterviewQuestion").disabled = isLoading;
}

async function requestNextQuestion() {
  const result = await request("/api/interview/next-question", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      functionality: $("#functionality").value.trim(),
      answers: interviewAnswers,
      asked_question_keys: [...askedQuestionKeys],
    }),
  });

  if (result.completed) return null;
  askedQuestionKeys.add(result.key);
  if (result.mode !== "Groq adaptive agent") {
    toast("Groq was unavailable; using the local interview fallback.");
  }
  return result;
}

async function advanceInterview(saveAnswer) {
  const answer = $("#interviewAnswer").value.trim();
  if (saveAnswer && !answer) {
    toast("Add an answer or choose Skip for now.");
    return;
  }
  if (answer) interviewAnswers[currentQuestion.key] = answer;

  questionIndex += 1;

  if (questionIndex >= INTERVIEW_QUESTION_LIMIT) {
    currentQuestion = null;
    renderQuestion();
    return;
  }

  setInterviewLoading(true);
  $("#interviewQuestion").textContent = "Groq is selecting the next question…";

  try {
    currentQuestion = await requestNextQuestion();
    renderQuestion();
  } catch (error) {
    questionIndex -= 1;
    toast(`Could not ask Groq for the next question: ${error.message}`);
    renderQuestion();
  } finally {
    setInterviewLoading(false);
  }
}

// ── Event listeners ────────────────────────────────────────────────

$("#interviewStartForm").addEventListener("submit", async (event) => {
  event.preventDefault();

  const functionality = $("#functionality").value.trim();
  const objective = $("#businessObjective").value.trim();
  const users = $("#usersRoles").value.trim();

  if (functionality.length < 3 || !objective || !users) {
    toast(
      "Complete the functionality, business objective, and users/roles to begin."
    );
    return;
  }

  interviewAnswers["business objective"] = objective;
  interviewAnswers["users and roles"] = users;
  askedQuestionKeys = new Set();
  questionIndex = 0;

  $("#interviewStartForm").classList.add("is-hidden");
  $("#interviewSession").classList.remove("is-hidden");
  $("#questionTopic").textContent = "Adaptive interview";
  $("#interviewQuestion").textContent = "Groq is selecting the first question…";
  updateProgressBar();
  setInterviewLoading(true);

  try {
    currentQuestion = await requestNextQuestion();
    renderQuestion();
  } catch (error) {
    $("#interviewSession").classList.add("is-hidden");
    $("#interviewStartForm").classList.remove("is-hidden");
    toast(`Could not start the Groq interview: ${error.message}`);
  } finally {
    setInterviewLoading(false);
  }
});

$("#continueInterview").addEventListener("click", () => advanceInterview(true));
$("#skipInterviewQuestion").addEventListener("click", () => advanceInterview(false));

$("#createProject").addEventListener("click", async () => {
  const button = $("#createProject");
  button.disabled = true;

  try {
    const data = new FormData();
    data.append("functionality", $("#functionality").value.trim());
    data.append("stakeholder_input", JSON.stringify(interviewAnswers));
    [...$("#files").files].forEach((file) => data.append("files", file));

    const result = await request("/api/projects", { method: "POST", body: data });
    projectId = result.project_id;
    displayDocuments(result.documents);
    $("#interviewComplete").classList.add("is-hidden");
    toast("Your sources are ready. Generate requirements when you are ready.");
  } catch (error) {
    toast(error.message);
  } finally {
    button.disabled = false;
  }
});

$("#generateButton").addEventListener("click", async () => {
  if (!projectId) return;
  const button = $("#generateButton");
  button.disabled = true;

  try {
    const project = await request(
      `/api/projects/${projectId}/requirements`,
      { method: "POST" }
    );
    displayRequirements(project);
    displayIssues(project.quality_issues);
    $("#sdlcPanel").classList.remove("is-hidden");

    const run = [...(project.agent_runs || [])]
      .reverse()
      .find((item) => item.agent === "Requirements Agent");

    toast(run?.output || "Evidence-grounded drafts are ready for review.");
  } catch (error) {
    toast(error.message);
  } finally {
    button.disabled = false;
  }
});

$("#sdlcButton").addEventListener("click", async () => {
  if (!projectId) return;
  const button = $("#sdlcButton");
  button.disabled = true;

  try {
    displaySdlc(
      await request(`/api/projects/${projectId}/sdlc`, { method: "POST" })
    );
    toast("SDLC recommendation generated. Human approval remains required.");
  } catch (error) {
    toast(error.message);
  } finally {
    button.disabled = false;
  }
});
