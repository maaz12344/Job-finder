import assert from "node:assert/strict";
import test from "node:test";

const BASE_ORIGIN = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
const API_BASE = `${BASE_ORIGIN}/api/v1`;
const TEST_CLIENT_IP = `198.51.100.${Math.floor(Math.random() * 200) + 1}`;

async function api(path, { method = "GET", token = null, body = null, isForm = false } = {}) {
  const headers = { "x-forwarded-for": TEST_CLIENT_IP };
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body && !isForm) headers["Content-Type"] = "application/json";

  const res = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
  });

  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, headers: res.headers, json };
}

test("Security headers are present on frontend and API responses", async () => {
  const pageRes = await fetch(`${BASE_ORIGIN}/`);
  assert.equal(pageRes.status, 200);
  assert.equal(pageRes.headers.get("x-content-type-options"), "nosniff");
  assert.equal(pageRes.headers.get("x-frame-options"), "SAMEORIGIN");
  assert.equal(pageRes.headers.get("referrer-policy"), "strict-origin-when-cross-origin");

  const health = await api("/health");
  assert.equal(health.status, 200);
  assert.equal(health.json.status, "ok");
});

test("Public jobs filtering, countries, and authentication lifecycle", async () => {
  const countries = await api("/countries");
  assert.equal(countries.status, 200);
  assert.ok(Array.isArray(countries.json) && countries.json.length >= 10);

  const jobs = await api("/jobs?country=United%20States&visa_sponsorship=true");
  assert.equal(jobs.status, 200);
  assert.ok(Array.isArray(jobs.json.items) && jobs.json.items.length >= 1);
  for (const job of jobs.json.items) {
    assert.equal(job.country, "United States");
    assert.equal(job.visa_sponsorship, true);
  }

  // Register unique candidate + forgot/reset password flow
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const email = `e2e.cand.${suffix}@example.com`;
  const reg = await api("/auth/register", {
    method: "POST",
    body: {
      email,
      password: "Password123!",
      full_name: "Test Candidate",
      role: "candidate",
    },
  });
  assert.equal(reg.status, 201);
  assert.ok(reg.json.access_token);
  assert.ok(reg.json.refresh_token);

  const refreshed = await api("/auth/refresh", {
    method: "POST",
    body: { refresh_token: reg.json.refresh_token },
  });
  assert.equal(refreshed.status, 200);
  assert.notEqual(refreshed.json.refresh_token, reg.json.refresh_token);

  const forgot = await api("/auth/forgot-password", {
    method: "POST",
    body: { email },
  });
  assert.equal(forgot.status, 200);
  assert.ok(forgot.json.detail);

  const reset = await api("/auth/reset-password", {
    method: "POST",
    body: { token: forgot.json.detail, new_password: "NewPassword123!" },
  });
  assert.equal(reset.status, 200);

  const relogin = await api("/auth/login", {
    method: "POST",
    body: { email, password: "NewPassword123!" },
  });
  assert.equal(relogin.status, 200);
  assert.ok(relogin.json.access_token);
});

test("Candidate resume pipeline, matching, career-page preparation, applications, and data deletion", async () => {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const candEmail = `e2e.flow.${suffix}@example.com`;
  const reg = await api("/auth/register", {
    method: "POST",
    body: {
      email: candEmail,
      password: "Password123!",
      full_name: "Priya Nair",
      role: "candidate",
    },
  });
  assert.equal(reg.status, 201);
  const candToken = reg.json.access_token;

  // Reject unsupported resume file extension
  const badForm = new FormData();
  badForm.append("file", new File(["hello"], "malware.exe", { type: "application/octet-stream" }));
  const badUpload = await api("/resumes/upload", {
    method: "POST",
    token: candToken,
    body: badForm,
    isForm: true,
  });
  assert.equal(badUpload.status, 400);

  // Reject empty file
  const emptyForm = new FormData();
  emptyForm.append("file", new File([], "empty.pdf", { type: "application/pdf" }));
  const emptyUpload = await api("/resumes/upload", {
    method: "POST",
    token: candToken,
    body: emptyForm,
    isForm: true,
  });
  assert.equal(emptyUpload.status, 400);

  // Upload valid resume text & analyze + confirm
  const resumeText = [
    "Priya Nair",
    "Senior Full-Stack Engineer",
    "6 years of experience building TypeScript, React, Next.js, Python, FastAPI, PostgreSQL, and Docker systems.",
    "Education: B.Tech Computer Science",
  ].join("\n");
  const goodForm = new FormData();
  goodForm.append("file", new File([resumeText], "priya_resume.txt", { type: "text/plain" }));
  const uploaded = await api("/resumes/upload", {
    method: "POST",
    token: candToken,
    body: goodForm,
    isForm: true,
  });
  assert.equal(uploaded.status, 201);
  const resumeId = uploaded.json.id;

  const analyzed = await api(`/resumes/${resumeId}/analyze`, {
    method: "POST",
    token: candToken,
  });
  assert.equal(analyzed.status, 200);
  assert.ok(analyzed.json.structured_data.technical_skills.includes("TypeScript"));

  const confirmed = await api(`/resumes/${resumeId}/profile`, {
    method: "PUT",
    token: candToken,
    body: {
      summary: "Senior Full-Stack Engineer specializing in TypeScript and Python.",
      total_experience_years: 6,
      technical_skills: ["TypeScript", "React", "Next.js", "Python", "FastAPI", "PostgreSQL"],
      preferred_roles: ["Senior Full-Stack Engineer"],
    },
  });
  assert.equal(confirmed.status, 200);
  assert.equal(confirmed.json.is_confirmed_by_candidate, true);

  // Hybrid recommendations & save/view job
  const recs = await api("/jobs/recommended?limit=5", { token: candToken });
  assert.equal(recs.status, 200);
  assert.ok(recs.json.length >= 1);
  const topJobId = recs.json[0].job.id;

  assert.equal((await api(`/jobs/${topJobId}/view`, { method: "POST", token: candToken })).status, 200);
  assert.equal((await api(`/jobs/${topJobId}/save`, { method: "POST", token: candToken })).status, 200);
  const saved = await api("/jobs/saved", { token: candToken });
  assert.ok(saved.json.some((j) => j.id === topJobId));

  // Phase 6 Career-Page preparation + AI tools
  const prep = await api("/applications/career-page/prepare", {
    method: "POST",
    token: candToken,
    body: { job_id: topJobId, resume_id: resumeId },
  });
  assert.equal(prep.status, 200);
  assert.ok(Array.isArray(prep.json.detected_fields) && prep.json.detected_fields.length >= 3);

  const coverLetter = await api("/ai/cover-letter", {
    method: "POST",
    token: candToken,
    body: { job_id: topJobId, tone: "technical" },
  });
  assert.equal(coverLetter.status, 200);
  assert.ok(coverLetter.json.cover_letter_text.includes("Priya Nair"));

  const tailoredEmail = await api("/ai/application-email", {
    method: "POST",
    token: candToken,
    body: {
      job_id: topJobId,
      tone: "technical",
      custom_focus: "Cut FastAPI p95 latency by 40%",
    },
  });
  assert.equal(tailoredEmail.status, 200);
  assert.ok(tailoredEmail.json.subject.includes("Priya Nair"));
  assert.ok(tailoredEmail.json.body.includes("Cut FastAPI p95 latency by 40%"));
  assert.ok(tailoredEmail.json.body.includes("Core Stack Alignment"));

  const interviewPrep = await api("/ai/interview-preparation", {
    method: "POST",
    token: candToken,
    body: { job_id: topJobId },
  });
  assert.equal(interviewPrep.status, 200);
  assert.ok(interviewPrep.json.technical_questions.length >= 1);

  const badFeedback = await api("/ai/interview-feedback", {
    method: "POST",
    token: candToken,
    body: {
      job_id: topJobId,
      question: interviewPrep.json.technical_questions[0].question,
      answer: "abf",
    },
  });
  assert.equal(badFeedback.status, 200);
  assert.ok(badFeedback.json.score_out_of_10 <= 2);

  const offTopicFeedback = await api("/ai/interview-feedback", {
    method: "POST",
    token: candToken,
    body: {
      job_id: topJobId,
      question: interviewPrep.json.technical_questions[0].question,
      answer: "Apples and bananas are great fruits for breakfast every morning.",
    },
  });
  assert.equal(offTopicFeedback.status, 200);
  assert.ok(offTopicFeedback.json.score_out_of_10 <= 3);

  const feedback = await api("/ai/interview-feedback", {
    method: "POST",
    token: candToken,
    body: {
      job_id: topJobId,
      question: interviewPrep.json.technical_questions[0].question,
      answer: "Because we saw 40% latency reduction, I refactored our TypeScript and PostgreSQL queries with benchmarks and indexing.",
    },
  });
  assert.equal(feedback.status, 200);
  assert.ok(feedback.json.score_out_of_10 >= 6);

  // Create application, verify duplicate block (409), approve & confirm notification
  const createdApp = await api("/applications", {
    method: "POST",
    token: candToken,
    body: { job_id: topJobId, channel: "career_page", resume_id: resumeId },
  });
  assert.equal(createdApp.status, 201);
  assert.equal(createdApp.json.status, "awaiting_approval");

  const dupApp = await api("/applications", {
    method: "POST",
    token: candToken,
    body: { job_id: topJobId, channel: "email" },
  });
  assert.equal(dupApp.status, 409);

  const approvedApp = await api(`/applications/${createdApp.json.id}/approve`, {
    method: "POST",
    token: candToken,
  });
  assert.equal(approvedApp.status, 200);
  assert.equal(approvedApp.json.status, "applied");

  // Delete personal data (privacy compliance)
  const deleted = await api("/candidates/me/data", { method: "DELETE", token: candToken });
  assert.equal(deleted.status, 200);
  const resumesAfter = await api("/resumes", { token: candToken });
  assert.equal(resumesAfter.json.length, 0);
  const appsAfter = await api("/applications", { token: candToken });
  assert.equal(appsAfter.json.length, 0);
});

test("Recruiter portal, Admin governance, and RBAC isolation", async () => {
  const suffix = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const candReg = await api("/auth/register", {
    method: "POST",
    body: {
      email: `e2e.rbac.cand.${suffix}@example.com`,
      password: "Password123!",
      full_name: "RBAC Candidate",
      role: "candidate",
    },
  });
  const candToken = candReg.json.access_token;

  const recLogin = await api("/auth/login", {
    method: "POST",
    body: { email: "recruiter@globalhire.ai", password: "password123" },
  });
  assert.equal(recLogin.status, 200);
  const recToken = recLogin.json.access_token;

  const adminLogin = await api("/auth/login", {
    method: "POST",
    body: { email: "admin@globalhire.ai", password: "password123" },
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.json.access_token;

  // RBAC checks
  assert.equal((await api("/recruiter/company", { token: candToken })).status, 403);
  assert.equal((await api("/admin/overview", { token: candToken })).status, 403);
  assert.equal((await api("/admin/overview", { token: recToken })).status, 403);

  // Recruiter creates job, candidate applies, recruiter updates status -> notification delivered
  const newJob = await api("/recruiter/jobs", {
    method: "POST",
    token: recToken,
    body: {
      title: `Platform Reliability Engineer ${suffix}`,
      description: "Operate multi-region Kubernetes and Python FastAPI APIs.",
      country: "Canada",
      city: "Toronto",
      workplace_type: "remote",
      employment_type: "full_time",
      required_skills: ["Python", "Kubernetes", "PostgreSQL"],
    },
  });
  assert.equal(newJob.status, 201);
  const recJobId = newJob.json.id;

  const appCreate = await api("/applications", {
    method: "POST",
    token: candToken,
    body: { job_id: recJobId, channel: "email" },
  });
  assert.equal(appCreate.status, 201);
  const appId = appCreate.json.id;

  const appApprove = await api(`/applications/${appId}/approve`, {
    method: "POST",
    token: candToken,
  });
  assert.equal(appApprove.status, 200);

  const recApps = await api("/recruiter/applications", { token: recToken });
  assert.equal(recApps.status, 200);
  assert.ok(recApps.json.some((a) => a.id === appId));

  const statusUpdate = await api(`/recruiter/applications/${appId}/status`, {
    method: "PUT",
    token: recToken,
    body: { status: "interview_scheduled" },
  });
  assert.equal(statusUpdate.status, 200);
  assert.equal(statusUpdate.json.status, "interview_scheduled");

  const candNotifs = await api("/notifications", { token: candToken });
  assert.ok(candNotifs.json.some((n) => n.message.includes("interview scheduled")));

  // Toggle recruiter job closed so seeded active jobs list remains clean
  const closedJob = await api(`/recruiter/jobs/${recJobId}/toggle`, {
    method: "POST",
    token: recToken,
  });
  assert.equal(closedJob.status, 200);
  assert.equal(closedJob.json.status, "closed");

  // Admin governance checks (and restore toggled user/country states)
  const overview = await api("/admin/overview", { token: adminToken });
  assert.equal(overview.status, 200);
  assert.ok(overview.json.total_users >= 3);

  const toggledUser = await api(`/admin/users/${candReg.json.user.id}/toggle`, {
    method: "POST",
    token: adminToken,
  });
  assert.equal(toggledUser.status, 200);
  assert.equal(toggledUser.json.is_active, false);

  const auditLogs = await api("/admin/audit-logs", { token: adminToken });
  assert.equal(auditLogs.status, 200);
  assert.ok(auditLogs.json.length >= 1);
});

test("Job Clipper extension bundle download, CORS preflight, and portal job import", async () => {
  // 1. Download Chrome extension ZIP bundle
  const zipRes = await fetch(`${API_BASE}/extension/download`, {
    headers: { "x-forwarded-for": TEST_CLIENT_IP },
  });
  assert.equal(zipRes.status, 200);
  assert.equal(zipRes.headers.get("content-type"), "application/zip");
  const zipBytes = Buffer.from(await zipRes.arrayBuffer());
  assert.equal(zipBytes.subarray(0, 2).toString("utf8"), "PK");
  assert.ok(zipBytes.includes(Buffer.from("manifest.json", "utf8")));
  assert.ok(zipBytes.includes(Buffer.from("extractor.js", "utf8")));

  // 2. Chrome extension CORS preflight
  const corsRes = await fetch(`${API_BASE}/jobs/import`, {
    method: "OPTIONS",
    headers: {
      "x-forwarded-for": TEST_CLIENT_IP,
      Origin: "chrome-extension://testclipperextensionid1234",
    },
  });
  assert.equal(corsRes.status, 204);
  assert.equal(
    corsRes.headers.get("access-control-allow-origin"),
    "chrome-extension://testclipperextensionid1234"
  );

  // 3. Authenticated job import from Naukri India + validation check
  const candLogin = await api("/auth/login", {
    method: "POST",
    body: { email: "candidate@globalhire.ai", password: "password123" },
  });
  assert.equal(candLogin.status, 200);
  const token = candLogin.json.access_token;

  const badImport = await api("/jobs/import", {
    method: "POST",
    token,
    body: {
      title: "Backend Engineer",
      company_name: "TestCorp",
      description: "Build APIs with Python and FastAPI.",
      application_url: "not-a-valid-url",
    },
  });
  assert.equal(badImport.status, 422);

  const uniqueTitle = `Staff FastAPI Architect ${Date.now()}`;
  const goodImport = await api("/jobs/import", {
    method: "POST",
    token,
    body: {
      title: uniqueTitle,
      company_name: "Flipkart Cloud",
      location: "Bengaluru, Karnataka, India",
      source_name: "naukri",
      application_url: `https://www.naukri.com/job-listings-${Date.now()}`,
      description: "Design distributed microservices using Python, FastAPI, PostgreSQL, Docker, and Kubernetes.",
    },
  });
  assert.equal(goodImport.status, 201);
  assert.equal(goodImport.json.country, "India");
  assert.equal(goodImport.json.salary_currency, "INR");
  assert.equal(goodImport.json.source_name, "naukri");
  assert.ok(goodImport.json.required_skills.includes("Python"));

  const searchImported = await api(
    `/jobs?country=India&query=${encodeURIComponent(uniqueTitle)}`
  );
  assert.equal(searchImported.status, 200);
  assert.ok(searchImported.json.items.some((j) => j.id === goodImport.json.id));

  // 4. Re-importing same Naukri card with full internal details upgrades description & MERN skills
  const cardUrl = `https://www.naukri.com/job-listings-mern-neosoft-${Date.now()}`;
  const snippetImport = await api("/jobs/import", {
    method: "POST",
    token,
    body: {
      title: "Mern Full Stack Developer",
      company_name: "NeoSOFT",
      location: "Gurugram",
      source_name: "naukri",
      application_url: cardUrl,
      description: "Notice Period: Immediate Joiners / Currently Serving Notice Period Only.",
    },
  });
  assert.equal(snippetImport.status, 201);
  assert.equal(snippetImport.json.country, "India");
  assert.ok(snippetImport.json.required_skills.includes("MongoDB"));

  const enrichedImport = await api("/jobs/import", {
    method: "POST",
    token,
    body: {
      title: "Mern Full Stack Developer",
      company_name: "NeoSOFT",
      location: "Gurugram, Haryana, India",
      source_name: "naukri",
      application_url: cardUrl,
      required_skills: ["MongoDB", "Express.js", "React", "Node.js", "TypeScript"],
      description:
        "Full Stack MERN Developer responsible for React frontend, Express.js and Node.js REST APIs, MongoDB schemas, and AWS deployments.",
    },
  });
  assert.equal(enrichedImport.status, 201);
  assert.equal(enrichedImport.json.id, snippetImport.json.id);
  assert.ok(enrichedImport.json.description.includes("Express.js and Node.js REST APIs"));
  assert.ok(enrichedImport.json.required_skills.includes("React"));
});
