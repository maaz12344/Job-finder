import crypto from "node:crypto";
import fs from "node:fs";
import nodePath from "node:path";
import { NextRequest, NextResponse } from "next/server";
import {
  analyzeResumeText,
  evaluateInterviewAnswer,
  extractTextFromUploadedBuffer,
  generateApplicationEmail,
  generateCoverLetter,
  generateInterviewPrep,
  getOrCreatePreferences,
  getOrCreateProfile,
  getOrCreateRecruiterCompany,
  getStore,
  getUserFromAuthHeader,
  importJobIntoStore,
  issueTokens,
  loginUser,
  prepareCareerPageApplication,
  recordAudit,
  registerUser,
  requestPasswordReset,
  resetPasswordWithToken,
  sanitizeUser,
  saveStoreSnapshot,
  scoreJobForCandidate,
  syncCompanyBoardInStore,
  syncMarketFeedsInStore,
} from "@/lib/mock-store";
import { CLIPPER_BUNDLE_FILES } from "@/lib/clipper-bundle";
import type {
  ApplicationItem,
  CompanyBoardItem,
  EmailConnectionItem,
  JobListing,
  JobSourceItem,
  NotificationPreference,
  RecruiterApplicationItem,
  ResumeItem,
  UserRole,
} from "@/types";

export const dynamic = "force-dynamic";

function jsonError(detail: string, status: number) {
  return NextResponse.json({ detail }, { status });
}

function nowIso() {
  return new Date().toISOString();
}

async function parseJsonBody<T>(req: NextRequest): Promise<T> {
  try {
    return (await req.json()) as T;
  } catch {
    return {} as T;
  }
}

function stripUserIdFromResume(r: ResumeItem & { userId?: string }): ResumeItem {
  const { userId: _ignored, ...rest } = r;
  void _ignored;
  return rest;
}

function stripUserIdFromApp(a: ApplicationItem & { userId?: string }): ApplicationItem {
  const { userId: _ignored, ...rest } = a;
  void _ignored;
  return rest;
}

const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(req: NextRequest): boolean {
  const limit = Math.max(30, Number(process.env.RATE_LIMIT_PER_MINUTE || "300"));
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const now = Date.now();
  const bucket = rateBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (bucket.count >= limit) {
    return false;
  }
  bucket.count += 1;
  return true;
}

function applyCorsHeaders(req: NextRequest, res: NextResponse): NextResponse {
  const origin = req.headers.get("origin");
  if (
    origin &&
    (/^chrome-extension:\/\/.+$/i.test(origin) ||
      /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin))
  ) {
    res.headers.set("Access-Control-Allow-Origin", origin);
    res.headers.set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS");
    res.headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type");
    res.headers.set("Vary", "Origin");
  }
  return res;
}

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC32_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZipArchive(files: Array<{ name: string; data: Buffer }>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBuf = Buffer.from(file.name, "utf8");
    const crc = crc32(file.data);
    const size = file.data.length;

    const localHeader = Buffer.alloc(30 + nameBuf.length);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0, 6);
    localHeader.writeUInt16LE(0, 8);
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0x5421, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(size, 18);
    localHeader.writeUInt32LE(size, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);
    nameBuf.copy(localHeader, 30);

    localParts.push(localHeader, file.data);

    const centralHeader = Buffer.alloc(46 + nameBuf.length);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(0, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0x5421, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(size, 20);
    centralHeader.writeUInt32LE(size, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);
    nameBuf.copy(centralHeader, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + size;
  }

  const centralBuffer = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(files.length, 8);
  eocd.writeUInt16LE(files.length, 10);
  eocd.writeUInt32LE(centralBuffer.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuffer, eocd]);
}

function getExtensionDirectory(): string | null {
  const candidates = [
    nodePath.resolve(process.cwd(), "chrome-extension"),
    nodePath.resolve(process.cwd(), "..", "chrome-extension"),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(dir) && fs.statSync(dir).isDirectory()) {
      return dir;
    }
  }
  return null;
}

async function handleRequest(
  req: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  if (!checkRateLimit(req)) {
    return jsonError("Rate limit exceeded. Please retry shortly.", 429);
  }
  const { path: segments } = await context.params;
  const path = `/${(segments || []).join("/")}`;
  const method = req.method.toUpperCase();
  const store = getStore();

  // Health
  if (path === "/health" && method === "GET") {
    return NextResponse.json({ status: "ok", mode: "in-memory" });
  }

  // Chrome Extension bundle download
  if (path === "/extension/download" && method === "GET") {
    const extDir = getExtensionDirectory();
    const entries = extDir
      ? fs
          .readdirSync(extDir)
          .filter((name) => !name.startsWith(".") && fs.statSync(nodePath.join(extDir, name)).isFile())
          .sort()
          .map((name) => ({
            name,
            data: fs.readFileSync(nodePath.join(extDir, name)),
          }))
      : Object.entries(CLIPPER_BUNDLE_FILES)
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([name, content]) => ({
            name,
            data: Buffer.from(content, "utf8"),
          }));

    const zipBuffer = buildZipArchive(entries);
    return new NextResponse(new Uint8Array(zipBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": 'attachment; filename="globalhire-job-clipper.zip"',
        "Cache-Control": "no-store",
      },
    });
  }

  // Countries (active only for public/candidate)
  if (path === "/countries" && method === "GET") {
    return NextResponse.json(store.countries.filter((c) => c.is_active));
  }

  // Auth
  if (path === "/auth/register" && method === "POST") {
    const body = await parseJsonBody<{
      email?: string;
      password?: string;
      full_name?: string;
      role?: UserRole;
    }>(req);
    if (!body.email || !body.password || !body.full_name) {
      return jsonError("email, password, and full_name are required.", 422);
    }
    const role: UserRole = body.role === "recruiter" ? "recruiter" : "candidate";
    const result = registerUser(body.email, body.password, body.full_name, role);
    if ("error" in result) {
      return jsonError(result.error, result.status);
    }
    return NextResponse.json(result, { status: 201 });
  }

  if (path === "/auth/login" && method === "POST") {
    const body = await parseJsonBody<{ email?: string; password?: string }>(req);
    if (!body.email || !body.password) {
      return jsonError("Email and password are required.", 422);
    }
    const result = loginUser(body.email, body.password);
    if ("error" in result) {
      return jsonError(result.error, result.status);
    }
    return NextResponse.json(result);
  }

  if (path === "/auth/refresh" && method === "POST") {
    const body = await parseJsonBody<{ refresh_token?: string }>(req);
    const userId = body.refresh_token ? store.refreshTokens.get(body.refresh_token) : undefined;
    const user = userId ? store.users.get(userId) : undefined;
    if (!user || !user.is_active) {
      return jsonError("Invalid refresh token.", 401);
    }
    if (body.refresh_token) {
      store.refreshTokens.delete(body.refresh_token);
    }
    return NextResponse.json(issueTokens(user));
  }

  if (path === "/auth/logout" && method === "POST") {
    const body = await parseJsonBody<{ refresh_token?: string }>(req);
    if (body.refresh_token) {
      store.refreshTokens.delete(body.refresh_token);
      saveStoreSnapshot(store);
    }
    return NextResponse.json({ message: "Logged out successfully." });
  }

  if (path === "/auth/forgot-password" && method === "POST") {
    const body = await parseJsonBody<{ email?: string }>(req);
    const token = body.email ? requestPasswordReset(body.email) : null;
    return NextResponse.json({
      message: "If an account with that email exists, a password reset token has been generated.",
      detail: token,
    });
  }

  if (path === "/auth/reset-password" && method === "POST") {
    const body = await parseJsonBody<{ token?: string; new_password?: string }>(req);
    if (!body.token || !body.new_password || body.new_password.length < 8) {
      return jsonError("Valid reset token and password (min 8 chars) are required.", 422);
    }
    const ok = resetPasswordWithToken(body.token, body.new_password);
    if (!ok) return jsonError("Invalid or expired reset token.", 400);
    return NextResponse.json({ message: "Password has been reset successfully." });
  }

  if (path === "/auth/me" && method === "GET") {
    const user = getUserFromAuthHeader(req.headers.get("authorization"));
    if (!user) return jsonError("Not authenticated.", 401);
    return NextResponse.json(sanitizeUser(user));
  }

  // Public Jobs search/list
  if (path === "/jobs" && method === "GET") {
    const sp = req.nextUrl.searchParams;
    const query = (sp.get("query") || "").trim().toLowerCase();
    const country = (sp.get("country") || "").trim().toLowerCase();
    const city = (sp.get("city") || "").trim().toLowerCase();
    const workplaceType = (sp.get("workplace_type") || "").trim().toLowerCase();
    const employmentType = (sp.get("employment_type") || "").trim().toLowerCase();
    const company = (sp.get("company") || "").trim().toLowerCase();
    const skill = (sp.get("skill") || "").trim().toLowerCase();
    const salaryMin = sp.get("salary_min") ? Number(sp.get("salary_min")) : null;
    const visaParam = sp.get("visa_sponsorship");
    const sortBy = sp.get("sort_by") || "published_at";
    const page = Math.max(1, Number(sp.get("page") || "1"));
    const pageSize = Math.min(100, Math.max(1, Number(sp.get("page_size") || "20")));

    const filtered = store.jobs.filter((job) => {
      if (job.status !== "active") return false;
      if (query) {
        const hay = `${job.title} ${job.company_name} ${job.description} ${job.required_skills.join(" ")}`.toLowerCase();
        if (!hay.includes(query)) return false;
      }
      if (country && (job.country || "").toLowerCase() !== country) return false;
      if (city && !(job.city || job.location || "").toLowerCase().includes(city)) return false;
      if (workplaceType && job.workplace_type.toLowerCase() !== workplaceType) return false;
      if (employmentType && job.employment_type.toLowerCase() !== employmentType) return false;
      if (company && !job.company_name.toLowerCase().includes(company)) return false;
      if (skill) {
        const allSkills = [...job.required_skills, ...job.preferred_skills].map((s) => s.toLowerCase());
        if (!allSkills.some((s) => s.includes(skill))) return false;
      }
      if (salaryMin && (!job.salary_max || job.salary_max < salaryMin)) return false;
      if (visaParam === "true" && job.visa_sponsorship !== true) return false;
      return true;
    });

    const sorted = [...filtered].sort((a, b) => {
      if (sortBy === "salary_desc") {
        return (b.salary_max || b.salary_min || 0) - (a.salary_max || a.salary_min || 0);
      }
      return (b.published_at || b.created_at).localeCompare(a.published_at || a.created_at);
    });

    const start = (page - 1) * pageSize;
    return NextResponse.json({
      items: sorted.slice(start, start + pageSize),
      total: sorted.length,
      page,
      page_size: pageSize,
    });
  }

  const user = getUserFromAuthHeader(req.headers.get("authorization"));

  if (path === "/jobs/saved" && method === "GET") {
    if (!user) return jsonError("Not authenticated.", 401);
    const saved = store.savedJobs.get(user.id) || new Set<string>();
    return NextResponse.json(store.jobs.filter((j) => saved.has(j.id)));
  }

  if (path === "/jobs/recently-viewed" && method === "GET") {
    if (!user) return jsonError("Not authenticated.", 401);
    const ids = store.recentlyViewed.get(user.id) || [];
    const list = ids
      .map((id) => store.jobs.find((j) => j.id === id))
      .filter((j): j is JobListing => Boolean(j));
    return NextResponse.json(list);
  }

  if (path === "/jobs/recommended" && method === "GET") {
    if (!user) return jsonError("Not authenticated.", 401);
    const limit = Math.min(50, Math.max(1, Number(req.nextUrl.searchParams.get("limit") || "20")));
    const profile = getOrCreateProfile(user.id);
    const prefs = getOrCreatePreferences(user.id);
    const matches = store.jobs
      .filter((j) => j.status === "active")
      .map((job) => scoreJobForCandidate(profile, prefs, job))
      .sort((a, b) => b.overall_score - a.overall_score)
      .slice(0, limit);
    return NextResponse.json(matches);
  }

  if (path === "/jobs/sync-feeds" && method === "POST") {
    if (!user) return jsonError("Not authenticated.", 401);
    const countryCode = req.nextUrl.searchParams.get("country") || "in";
    const results = await syncMarketFeedsInStore(user, countryCode);
    return NextResponse.json(results);
  }

  if (path === "/jobs/import" && method === "POST") {
    if (!user) return jsonError("Not authenticated.", 401);
    const body = await parseJsonBody<{
      title?: string;
      company_name?: string;
      description?: string;
      application_url?: string;
      original_job_url?: string | null;
      location?: string | null;
      country?: string | null;
      city?: string | null;
      workplace_type?: string | null;
      employment_type?: string | null;
      required_skills?: string[];
      salary_min?: number | null;
      salary_max?: number | null;
      salary_currency?: string | null;
      source_name?: string | null;
      source_job_id?: string | null;
    }>(req);

    if (!body.title || body.title.trim().length < 2) {
      return jsonError("Job title is required.", 422);
    }
    if (!body.company_name || body.company_name.trim().length < 1) {
      return jsonError("Company name is required.", 422);
    }
    if (!body.description || body.description.trim().length < 10) {
      return jsonError("Job description (at least 10 characters) is required.", 422);
    }
    if (!body.application_url || !/^https?:\/\//i.test(body.application_url.trim())) {
      return jsonError("A valid http(s) application_url is required.", 422);
    }

    const imported = importJobIntoStore(user, {
      title: body.title,
      company_name: body.company_name,
      description: body.description,
      application_url: body.application_url,
      original_job_url: body.original_job_url,
      location: body.location,
      country: body.country,
      city: body.city,
      workplace_type: body.workplace_type,
      employment_type: body.employment_type,
      required_skills: Array.isArray(body.required_skills) ? body.required_skills : [],
      salary_min: typeof body.salary_min === "number" ? body.salary_min : null,
      salary_max: typeof body.salary_max === "number" ? body.salary_max : null,
      salary_currency: body.salary_currency,
      source_name: body.source_name,
      source_job_id: body.source_job_id,
    });
    return NextResponse.json(imported, { status: 201 });
  }

  const jobViewMatch = path.match(/^\/jobs\/([^/]+)\/view$/);
  if (jobViewMatch && method === "POST") {
    if (!user) return NextResponse.json({ message: "ok" });
    const jobId = jobViewMatch[1];
    const current = (store.recentlyViewed.get(user.id) || []).filter((id) => id !== jobId);
    current.unshift(jobId);
    store.recentlyViewed.set(user.id, current.slice(0, 8));
    saveStoreSnapshot(store);
    return NextResponse.json({ message: "Recorded view." });
  }

  const jobSaveMatch = path.match(/^\/jobs\/([^/]+)\/save$/);
  if (jobSaveMatch) {
    if (!user) return jsonError("Not authenticated.", 401);
    const jobId = jobSaveMatch[1];
    const job = store.jobs.find((j) => j.id === jobId);
    if (!job) return jsonError("Job not found.", 404);
    const set = store.savedJobs.get(user.id) || new Set<string>();
    if (method === "POST") {
      set.add(jobId);
      store.savedJobs.set(user.id, set);
      saveStoreSnapshot(store);
      return NextResponse.json({ message: "Job saved." });
    }
    if (method === "DELETE") {
      set.delete(jobId);
      store.savedJobs.set(user.id, set);
      saveStoreSnapshot(store);
      return NextResponse.json({ message: "Job removed from saved list." });
    }
  }

  const jobDetailMatch = path.match(/^\/jobs\/([^/]+)$/);
  if (jobDetailMatch && method === "GET") {
    const job = store.jobs.find((j) => j.id === jobDetailMatch[1]);
    if (!job) return jsonError("Job not found.", 404);
    return NextResponse.json(job);
  }

  // Protected routes below
  if (!user) {
    return jsonError("Not authenticated.", 401);
  }

  // Candidate Profile & Preferences
  if (path === "/candidates/me" && method === "GET") {
    return NextResponse.json(getOrCreateProfile(user.id));
  }

  if (path === "/candidates/me" && method === "PUT") {
    const body = await parseJsonBody<Record<string, unknown>>(req);
    const profile = getOrCreateProfile(user.id);
    Object.assign(profile, body, { updated_at: nowIso() });
    store.profiles.set(user.id, profile);
    saveStoreSnapshot(store);
    return NextResponse.json(profile);
  }

  if (path === "/candidates/me/preferences" && method === "GET") {
    return NextResponse.json(getOrCreatePreferences(user.id));
  }

  if (path === "/candidates/me/preferences" && method === "PUT") {
    const body = await parseJsonBody<Record<string, unknown>>(req);
    const prefs = getOrCreatePreferences(user.id);
    Object.assign(prefs, body);
    store.preferences.set(user.id, prefs);
    saveStoreSnapshot(store);
    return NextResponse.json(prefs);
  }

  if (path === "/candidates/me/data" && method === "DELETE") {
    for (const [rid, res] of store.resumes.entries()) {
      if (res.userId === user.id) store.resumes.delete(rid);
    }
    for (const [aid, app] of store.applications.entries()) {
      if (app.userId === user.id) store.applications.delete(aid);
    }
    store.emailConnections.delete(user.id);
    store.notifications.delete(user.id);
    store.savedJobs.delete(user.id);
    store.recentlyViewed.delete(user.id);
    store.profiles.delete(user.id);
    store.preferences.delete(user.id);
    recordAudit(user, "candidate.data_deleted", "user", user.id);
    return NextResponse.json({ message: "Personal candidate data deleted." });
  }

  // Resumes
  if (path === "/resumes" && method === "GET") {
    const list = Array.from(store.resumes.values())
      .filter((r) => r.userId === user.id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map(stripUserIdFromResume);
    return NextResponse.json(list);
  }

  if (path === "/resumes/upload" && method === "POST") {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return jsonError("Resume file is required.", 400);
    }
    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    if (!["pdf", "docx", "txt"].includes(ext)) {
      return jsonError("Only PDF and DOCX files are supported.", 400);
    }
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const maxMb = Math.max(1, Number(process.env.MAX_UPLOAD_SIZE_MB || "10"));
    if (buffer.byteLength === 0) {
      return jsonError("Uploaded file is empty.", 400);
    }
    if (buffer.byteLength > maxMb * 1024 * 1024) {
      return jsonError(`File exceeds maximum size of ${maxMb} MB.`, 413);
    }

    const { text, method: extractionMethod } = extractTextFromUploadedBuffer(buffer, file.name);
    const profile = getOrCreateProfile(user.id);
    const existingCount = Array.from(store.resumes.values()).filter(
      (r) => r.userId === user.id
    ).length;

    const resumeId = `res-${crypto.randomUUID()}`;
    const resume = {
      id: resumeId,
      userId: user.id,
      candidate_id: profile.id,
      original_filename: file.name.slice(0, 255),
      content_type: file.type || "application/octet-stream",
      file_size_bytes: buffer.byteLength,
      file_extension: ext,
      extracted_text: text,
      extraction_method: extractionMethod,
      is_primary: existingCount === 0,
      created_at: nowIso(),
      updated_at: nowIso(),
      extraction: null,
    };
    store.resumes.set(resumeId, resume);
    recordAudit(user, "resume.upload", "resume", resumeId, { filename: resume.original_filename });
    return NextResponse.json(stripUserIdFromResume(resume), { status: 201 });
  }

  const resumeAnalyzeMatch = path.match(/^\/resumes\/([^/]+)\/analyze$/);
  if (resumeAnalyzeMatch && method === "POST") {
    const resume = store.resumes.get(resumeAnalyzeMatch[1]);
    if (!resume || resume.userId !== user.id) {
      return jsonError("Resume not found.", 404);
    }
    const extraction = analyzeResumeText(resume);
    resume.extraction = extraction;
    resume.updated_at = nowIso();
    saveStoreSnapshot(store);
    return NextResponse.json(extraction);
  }

  const resumeProfileMatch = path.match(/^\/resumes\/([^/]+)\/profile$/);
  if (resumeProfileMatch && method === "PUT") {
    const resume = store.resumes.get(resumeProfileMatch[1]);
    if (!resume || resume.userId !== user.id) {
      return jsonError("Resume not found.", 404);
    }
    const body = await parseJsonBody<{
      summary?: string | null;
      total_experience_years?: number | null;
      technical_skills?: string[];
      soft_skills?: string[];
      preferred_roles?: string[];
      education?: Record<string, unknown>[];
      experience?: Record<string, unknown>[];
      certifications?: string[];
      projects?: Record<string, unknown>[];
    }>(req);

    const profile = getOrCreateProfile(user.id);
    if (body.summary !== undefined) profile.summary = body.summary;
    if (body.total_experience_years !== undefined) {
      profile.total_experience_years = body.total_experience_years;
    }
    if (body.technical_skills) profile.technical_skills = body.technical_skills;
    if (body.soft_skills) profile.soft_skills = body.soft_skills;
    if (body.preferred_roles) profile.preferred_roles = body.preferred_roles;
    if (body.education) profile.education = body.education;
    if (body.experience) profile.experience = body.experience;
    if (body.certifications) profile.certifications = body.certifications;
    if (body.projects) profile.projects = body.projects;
    profile.updated_at = nowIso();

    const baseExtraction = resume.extraction || analyzeResumeText(resume);
    baseExtraction.structured_data = {
      ...baseExtraction.structured_data,
      professional_summary: body.summary ?? baseExtraction.structured_data.professional_summary,
      technical_skills: body.technical_skills ?? baseExtraction.structured_data.technical_skills,
      soft_skills: body.soft_skills ?? baseExtraction.structured_data.soft_skills,
      total_experience_years:
        body.total_experience_years ?? baseExtraction.structured_data.total_experience_years,
      preferred_job_roles: body.preferred_roles ?? baseExtraction.structured_data.preferred_job_roles,
    };
    baseExtraction.is_confirmed_by_candidate = true;
    baseExtraction.updated_at = nowIso();
    resume.extraction = baseExtraction;
    resume.updated_at = nowIso();
    saveStoreSnapshot(store);
    return NextResponse.json(baseExtraction);
  }

  const resumeItemMatch = path.match(/^\/resumes\/([^/]+)$/);
  if (resumeItemMatch) {
    const resume = store.resumes.get(resumeItemMatch[1]);
    if (!resume || resume.userId !== user.id) {
      return jsonError("Resume not found.", 404);
    }
    if (method === "GET") {
      return NextResponse.json(stripUserIdFromResume(resume));
    }
    if (method === "DELETE") {
      store.resumes.delete(resume.id);
      recordAudit(user, "resume.delete", "resume", resume.id);
      return NextResponse.json({ message: "Resume deleted successfully." });
    }
  }

  // Career-page preparation (Phase 6)
  if (path === "/applications/career-page/prepare" && method === "POST") {
    const body = await parseJsonBody<{ job_id?: string; resume_id?: string | null }>(req);
    const job = store.jobs.find((j) => j.id === body.job_id);
    if (!job) return jsonError("Job not found.", 404);
    const profile = getOrCreateProfile(user.id);
    const resume =
      (body.resume_id ? store.resumes.get(body.resume_id) : null) ||
      Array.from(store.resumes.values()).find((r) => r.userId === user.id && r.is_primary) ||
      Array.from(store.resumes.values()).find((r) => r.userId === user.id) ||
      null;
    const prep = prepareCareerPageApplication(job, user, profile, resume);
    return NextResponse.json(prep);
  }

  // Applications
  if (path === "/applications" && method === "GET") {
    const list = Array.from(store.applications.values())
      .filter((a) => a.userId === user.id)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map(stripUserIdFromApp);
    return NextResponse.json(list);
  }

  if (path === "/applications" && method === "POST") {
    const body = await parseJsonBody<{
      job_id?: string;
      channel?: string;
      resume_id?: string | null;
      generate_with_ai?: boolean;
      email_recipient?: string;
      email_subject?: string;
      email_body?: string;
      cover_letter_text?: string;
      notes?: string;
    }>(req);
    const job = store.jobs.find((j) => j.id === body.job_id);
    if (!job) return jsonError("Job not found.", 404);

    const existing = Array.from(store.applications.values()).find(
      (a) => a.userId === user.id && a.job_id === job.id
    );
    if (existing) {
      return jsonError("An application for this job already exists.", 409);
    }

    const profile = getOrCreateProfile(user.id);
    const channel = body.channel === "career_page" ? "career_page" : "email";
    const resume =
      (body.resume_id ? store.resumes.get(body.resume_id) : null) ||
      Array.from(store.resumes.values()).find((r) => r.userId === user.id && r.is_primary) ||
      null;

    const generatedEmail = generateApplicationEmail(user, profile, job);
    const generatedCoverLetter = generateCoverLetter(user, profile, job);
    const careerPrep =
      channel === "career_page" ? prepareCareerPageApplication(job, user, profile, resume) : null;

    const appId = `app-${crypto.randomUUID()}`;
    const slugCompany = job.company_name.toLowerCase().replace(/[^a-z0-9]/g, "");
    const created = {
      id: appId,
      userId: user.id,
      candidate_id: profile.id,
      job_id: job.id,
      resume_id: resume?.id || null,
      channel,
      status: "awaiting_approval",
      application_url: job.application_url,
      email_recipient:
        channel === "email"
          ? body.email_recipient || `careers@${slugCompany}.example.com`
          : null,
      email_subject:
        channel === "email" ? body.email_subject || generatedEmail.subject : null,
      email_body: channel === "email" ? body.email_body || generatedEmail.body : null,
      cover_letter_text: body.cover_letter_text || generatedCoverLetter,
      submission_confirmation: null,
      notes: body.notes || null,
      follow_up_date: null,
      career_page_prep: careerPrep,
      applied_at: null,
      created_at: nowIso(),
      updated_at: nowIso(),
      job,
      events: [
        {
          id: `evt-${crypto.randomUUID()}`,
          event_type: "application.created",
          from_status: null,
          to_status: "awaiting_approval",
          created_at: nowIso(),
        },
      ],
    };
    store.applications.set(appId, created);
    recordAudit(user, "application.create", "application", appId, { job_id: job.id, channel });
    return NextResponse.json(stripUserIdFromApp(created), { status: 201 });
  }

  const appActionMatch = path.match(/^\/applications\/([^/]+)\/(approve|reject|withdraw)$/);
  if (appActionMatch && method === "POST") {
    const [, appId, action] = appActionMatch;
    const app = store.applications.get(appId);
    if (!app || app.userId !== user.id) {
      return jsonError("Application not found.", 404);
    }
    const prev = app.status;
    if (action === "approve") {
      if (app.status === "applied") {
        return jsonError("Application has already been submitted.", 409);
      }
      if (app.channel === "email" && (!app.email_recipient || !app.email_subject || !app.email_body)) {
        return jsonError(
          "email_recipient, email_subject, and email_body are required before sending.",
          422
        );
      }
      app.status = "applied";
      app.applied_at = nowIso();
      app.submission_confirmation = `submitted:${app.channel}:${nowIso()}`;
      app.events.push({
        id: `evt-${crypto.randomUUID()}`,
        event_type: "application.approved_and_submitted",
        from_status: prev,
        to_status: "applied",
        created_at: nowIso(),
      });
      const conns = store.emailConnections.get(user.id) || [];
      if (app.channel === "email" && conns.length > 0) {
        conns[0].daily_sent_count += 1;
        conns[0].last_sent_at = nowIso();
      }
      const userNotifs = store.notifications.get(user.id) || [];
      userNotifs.unshift({
        id: `notif-${crypto.randomUUID()}`,
        user_id: user.id,
        category: "application",
        title: `Application submitted: ${app.job.title}`,
        message: `Your approved ${app.channel.replace("_", " ")} application to ${app.job.company_name} has been recorded.`,
        link: "/dashboard/applications",
        is_read: false,
        read_at: null,
        created_at: nowIso(),
      });
      store.notifications.set(user.id, userNotifs);
      recordAudit(user, "application.approve", "application", app.id);
    } else if (action === "reject") {
      app.status = "rejected";
      app.events.push({
        id: `evt-${crypto.randomUUID()}`,
        event_type: "application.rejected_by_candidate",
        from_status: prev,
        to_status: "rejected",
        created_at: nowIso(),
      });
      saveStoreSnapshot(store);
    } else if (action === "withdraw") {
      app.status = "withdrawn";
      app.events.push({
        id: `evt-${crypto.randomUUID()}`,
        event_type: "application.withdrawn",
        from_status: prev,
        to_status: "withdrawn",
        created_at: nowIso(),
      });
      saveStoreSnapshot(store);
    }
    app.updated_at = nowIso();
    saveStoreSnapshot(store);
    return NextResponse.json(stripUserIdFromApp(app));
  }

  const appItemMatch = path.match(/^\/applications\/([^/]+)$/);
  if (appItemMatch) {
    const app = store.applications.get(appItemMatch[1]);
    if (!app || app.userId !== user.id) {
      return jsonError("Application not found.", 404);
    }
    if (method === "GET") {
      return NextResponse.json(stripUserIdFromApp(app));
    }
    if (method === "PUT") {
      const body = await parseJsonBody<Record<string, unknown>>(req);
      Object.assign(app, body, { updated_at: nowIso() });
      app.events.push({
        id: `evt-${crypto.randomUUID()}`,
        event_type: "application.edited",
        from_status: app.status,
        to_status: app.status,
        created_at: nowIso(),
      });
      saveStoreSnapshot(store);
      return NextResponse.json(stripUserIdFromApp(app));
    }
  }

  // Email Connections
  if (path === "/email-connections" && method === "GET") {
    return NextResponse.json(store.emailConnections.get(user.id) || []);
  }

  if (path === "/email-connections/connect" && method === "POST") {
    const body = await parseJsonBody<{
      provider?: string;
      email_address?: string;
      access_token?: string;
      scopes?: string[];
    }>(req);
    if (!body.provider || !body.email_address || !body.access_token) {
      return jsonError("provider, email_address, and access_token are required.", 422);
    }
    const existing = store.emailConnections.get(user.id) || [];
    const item: EmailConnectionItem = {
      id: `email-${crypto.randomUUID()}`,
      user_id: user.id,
      provider: body.provider,
      email_address: body.email_address,
      scopes: body.scopes || ["send"],
      is_active: true,
      daily_sent_count: 0,
      last_sent_at: null,
      created_at: nowIso(),
    };
    const updated = [...existing.filter((c) => c.provider !== body.provider), item];
    store.emailConnections.set(user.id, updated);
    recordAudit(user, "email.connect", "email_connection", item.id, { provider: body.provider });
    return NextResponse.json(item, { status: 201 });
  }

  const emailDeleteMatch = path.match(/^\/email-connections\/([^/]+)$/);
  if (emailDeleteMatch && method === "DELETE") {
    const existing = store.emailConnections.get(user.id) || [];
    store.emailConnections.set(
      user.id,
      existing.filter((c) => c.id !== emailDeleteMatch[1])
    );
    recordAudit(user, "email.disconnect", "email_connection", emailDeleteMatch[1]);
    return NextResponse.json({ message: "Email connection disconnected." });
  }

  // AI Endpoints
  if (path === "/ai/status" && method === "GET") {
    return NextResponse.json({
      available: true,
      model: process.env.OLLAMA_MODEL || "local-analyzer",
      embed_model: process.env.OLLAMA_EMBED_MODEL || "hybrid-local",
    });
  }

  if (path === "/ai/cover-letter" && method === "POST") {
    const body = await parseJsonBody<{
      job_id?: string;
      tone?: "executive" | "technical" | "concise";
      custom_focus?: string;
    }>(req);
    const job = store.jobs.find((j) => j.id === body.job_id);
    if (!job) return jsonError("Job not found.", 404);
    const profile = getOrCreateProfile(user.id);
    return NextResponse.json({
      job_id: job.id,
      cover_letter_text: generateCoverLetter(user, profile, job, {
        tone: body.tone,
        customFocus: body.custom_focus,
      }),
    });
  }

  if (path === "/ai/application-email" && method === "POST") {
    const body = await parseJsonBody<{
      job_id?: string;
      tone?: "executive" | "technical" | "concise";
      custom_focus?: string;
    }>(req);
    const job = store.jobs.find((j) => j.id === body.job_id);
    if (!job) return jsonError("Job not found.", 404);
    const profile = getOrCreateProfile(user.id);
    return NextResponse.json(
      generateApplicationEmail(user, profile, job, {
        tone: body.tone,
        customFocus: body.custom_focus,
      })
    );
  }

  if (path === "/ai/interview-preparation" && method === "POST") {
    const body = await parseJsonBody<{ job_id?: string }>(req);
    const job = store.jobs.find((j) => j.id === body.job_id);
    if (!job) return jsonError("Job not found.", 404);
    return NextResponse.json(generateInterviewPrep(job));
  }

  if (path === "/ai/interview-feedback" && method === "POST") {
    const body = await parseJsonBody<{
      job_id?: string | null;
      question?: string;
      answer?: string;
      role_title?: string;
    }>(req);
    if (!body.question || !body.answer) {
      return jsonError("question and answer are required.", 422);
    }
    const job = body.job_id ? store.jobs.find((j) => j.id === body.job_id) : undefined;
    return NextResponse.json(
      evaluateInterviewAnswer(body.question, body.answer, job?.title || body.role_title)
    );
  }

  if (path === "/ai/job-match" && method === "POST") {
    const body = await parseJsonBody<{ job_id?: string }>(req);
    const job = store.jobs.find((j) => j.id === body.job_id);
    if (!job) return jsonError("Job not found.", 404);
    return NextResponse.json(
      scoreJobForCandidate(getOrCreateProfile(user.id), getOrCreatePreferences(user.id), job)
    );
  }

  // Notifications
  if (path === "/notifications" && method === "GET") {
    return NextResponse.json(store.notifications.get(user.id) || []);
  }

  if (path === "/notifications/read-all" && method === "POST") {
    const items = store.notifications.get(user.id) || [];
    const ts = nowIso();
    for (const n of items) {
      if (!n.is_read) {
        n.is_read = true;
        n.read_at = ts;
      }
    }
    saveStoreSnapshot(store);
    return NextResponse.json({ message: `Marked ${items.length} notifications as read.` });
  }

  const notifReadMatch = path.match(/^\/notifications\/([^/]+)\/read$/);
  if (notifReadMatch && method === "POST") {
    const items = store.notifications.get(user.id) || [];
    const item = items.find((n) => n.id === notifReadMatch[1]);
    if (!item) return jsonError("Notification not found.", 404);
    item.is_read = true;
    item.read_at = nowIso();
    saveStoreSnapshot(store);
    return NextResponse.json(item);
  }

  if (path === "/notifications/preferences") {
    let pref = store.notificationPrefs.get(user.id);
    if (!pref) {
      pref = {
        id: `npref-${crypto.randomUUID()}`,
        user_id: user.id,
        in_app_enabled: true,
        email_enabled: false,
        frequency: "daily",
        min_match_score: 60,
      };
      store.notificationPrefs.set(user.id, pref);
    }
    if (method === "GET") return NextResponse.json(pref);
    if (method === "PUT") {
      const body = await parseJsonBody<Partial<NotificationPreference>>(req);
      Object.assign(pref, body);
      store.notificationPrefs.set(user.id, pref);
      saveStoreSnapshot(store);
      return NextResponse.json(pref);
    }
  }

  // Recruiter Portal APIs
  if (path.startsWith("/recruiter")) {
    if (user.role !== "recruiter" && user.role !== "admin") {
      return jsonError("Recruiter role required.", 403);
    }

    if (path === "/recruiter/company") {
      const company = getOrCreateRecruiterCompany(user);
      if (method === "GET") return NextResponse.json(company);
      if (method === "PUT") {
        const body = await parseJsonBody<Record<string, unknown>>(req);
        Object.assign(company, body, { updated_at: nowIso() });
        store.companies.set(user.id, company);
        recordAudit(user, "recruiter.company_updated", "company", company.id);
        return NextResponse.json(company);
      }
    }

    if (path === "/recruiter/jobs") {
      const company = getOrCreateRecruiterCompany(user);
      if (method === "GET") {
        return NextResponse.json(store.jobs.filter((j) => j.company_id === company.id));
      }
      if (method === "POST") {
        const body = await parseJsonBody<{
          title?: string;
          description?: string;
          country?: string;
          city?: string;
          workplace_type?: string;
          employment_type?: string;
          salary_min?: number | null;
          salary_max?: number | null;
          salary_currency?: string | null;
          required_skills?: string[];
          experience_min_years?: number | null;
          visa_sponsorship?: boolean;
          application_url?: string;
        }>(req);
        if (!body.title || !body.description) {
          return jsonError("title and description are required.", 422);
        }
        const jobId = `job-${crypto.randomUUID()}`;
        const location = [body.city, body.country].filter(Boolean).join(", ") || "Remote";
        const created: JobListing = {
          id: jobId,
          company_id: company.id,
          title: body.title,
          company_name: company.name,
          description: body.description,
          location,
          country: body.country || company.country || "Worldwide Remote",
          city: body.city || null,
          salary_min: body.salary_min ?? null,
          salary_max: body.salary_max ?? null,
          salary_currency: body.salary_currency || "USD",
          employment_type: body.employment_type || "full_time",
          workplace_type: body.workplace_type || "hybrid",
          required_skills: body.required_skills || [],
          preferred_skills: [],
          experience_min_years: body.experience_min_years ?? null,
          experience_max_years: null,
          education_requirements: null,
          visa_sponsorship: Boolean(body.visa_sponsorship),
          source_name: "direct_recruiter",
          source_job_id: jobId,
          original_job_url: body.application_url || company.career_page_url || `https://globalhire.ai/jobs/${jobId}`,
          application_url: body.application_url || company.career_page_url || `https://globalhire.ai/jobs/${jobId}`,
          published_at: nowIso(),
          status: "active",
          created_at: nowIso(),
        };
        store.jobs.unshift(created);
        recordAudit(user, "recruiter.job_published", "job", jobId, { title: created.title });
        return NextResponse.json(created, { status: 201 });
      }
    }

    const recJobToggle = path.match(/^\/recruiter\/jobs\/([^/]+)\/toggle$/);
    if (recJobToggle && method === "POST") {
      const company = getOrCreateRecruiterCompany(user);
      const job = store.jobs.find((j) => j.id === recJobToggle[1] && j.company_id === company.id);
      if (!job) return jsonError("Job not found.", 404);
      job.status = job.status === "active" ? "closed" : "active";
      recordAudit(user, "recruiter.job_status_changed", "job", job.id, { status: job.status });
      return NextResponse.json(job);
    }

    const recJobUpdate = path.match(/^\/recruiter\/jobs\/([^/]+)$/);
    if (recJobUpdate && method === "PUT") {
      const company = getOrCreateRecruiterCompany(user);
      const job = store.jobs.find((j) => j.id === recJobUpdate[1] && j.company_id === company.id);
      if (!job) return jsonError("Job not found.", 404);
      const body = await parseJsonBody<Partial<JobListing>>(req);
      Object.assign(job, body);
      saveStoreSnapshot(store);
      return NextResponse.json(job);
    }

    if (path === "/recruiter/applications" && method === "GET") {
      const company = getOrCreateRecruiterCompany(user);
      const companyJobIds = new Set(
        store.jobs.filter((j) => j.company_id === company.id).map((j) => j.id)
      );
      const items: RecruiterApplicationItem[] = [];
      for (const app of store.applications.values()) {
        if (!companyJobIds.has(app.job_id)) continue;
        if (app.status === "draft" || app.status === "awaiting_approval") continue;
        const candUser = store.users.get(app.userId);
        const candProfile = store.profiles.get(app.userId);
        items.push({
          id: app.id,
          job_id: app.job_id,
          job_title: app.job.title,
          candidate_name: candUser?.full_name || "Candidate",
          candidate_email: candUser?.email || "",
          candidate_headline: candProfile?.headline || null,
          candidate_skills: candProfile?.technical_skills || [],
          candidate_experience_years: candProfile?.total_experience_years ?? null,
          channel: app.channel,
          status: app.status,
          cover_letter_text: app.cover_letter_text,
          applied_at: app.applied_at,
          updated_at: app.updated_at,
        });
      }
      return NextResponse.json(items);
    }

    const recAppStatus = path.match(/^\/recruiter\/applications\/([^/]+)\/status$/);
    if (recAppStatus && method === "PUT") {
      const app = store.applications.get(recAppStatus[1]);
      if (!app) return jsonError("Application not found.", 404);
      const body = await parseJsonBody<{ status?: string }>(req);
      const allowed = new Set([
        "applied",
        "under_review",
        "interview_scheduled",
        "offer_received",
        "rejected",
      ]);
      if (!body.status || !allowed.has(body.status)) {
        return jsonError("Invalid application status.", 422);
      }
      const prev = app.status;
      app.status = body.status;
      app.updated_at = nowIso();
      app.events.push({
        id: `evt-${crypto.randomUUID()}`,
        event_type: "recruiter.status_updated",
        from_status: prev,
        to_status: body.status,
        created_at: nowIso(),
      });
      const notifs = store.notifications.get(app.userId) || [];
      notifs.unshift({
        id: `notif-${crypto.randomUUID()}`,
        user_id: app.userId,
        category: "application",
        title: `Application update: ${app.job.title}`,
        message: `${app.job.company_name} updated your application status to "${body.status.replace("_", " ")}".`,
        link: "/dashboard/applications",
        is_read: false,
        read_at: null,
        created_at: nowIso(),
      });
      store.notifications.set(app.userId, notifs);
      recordAudit(user, "recruiter.application_status", "application", app.id, { status: body.status });
      return NextResponse.json({ message: "Status updated.", status: app.status });
    }
  }

  // Admin Console APIs
  if (path.startsWith("/admin")) {
    if (user.role !== "admin") {
      return jsonError("Administrator role required.", 403);
    }

    if (path === "/admin/overview" && method === "GET") {
      return NextResponse.json({
        total_users: store.users.size,
        active_jobs: store.jobs.filter((j) => j.status === "active").length,
        total_applications: store.applications.size,
        active_boards: store.companyBoards.filter((b) => b.integration_status === "active").length,
        active_countries: store.countries.filter((c) => c.is_active).length,
      });
    }

    if (path === "/admin/users" && method === "GET") {
      return NextResponse.json(Array.from(store.users.values()).map(sanitizeUser));
    }

    const adminUserToggle = path.match(/^\/admin\/users\/([^/]+)\/toggle$/);
    if (adminUserToggle && method === "POST") {
      const target = store.users.get(adminUserToggle[1]);
      if (!target) return jsonError("User not found.", 404);
      if (target.id === user.id) return jsonError("Cannot deactivate your own admin account.", 400);
      target.is_active = !target.is_active;
      recordAudit(user, "admin.user_toggle", "user", target.id, { is_active: target.is_active });
      return NextResponse.json(sanitizeUser(target));
    }

    if (path === "/admin/job-sources") {
      if (method === "GET") return NextResponse.json(store.jobSources);
      if (method === "POST") {
        const body = await parseJsonBody<{
          name?: string;
          source_type?: string;
          base_url?: string;
          rate_limit_per_minute?: number;
        }>(req);
        if (!body.name || !body.source_type) {
          return jsonError("name and source_type are required.", 422);
        }
        const created: JobSourceItem = {
          id: `src-${crypto.randomUUID()}`,
          name: body.name,
          source_type: body.source_type,
          base_url: body.base_url || null,
          is_active: true,
          rate_limit_per_minute: body.rate_limit_per_minute || 60,
          created_at: nowIso(),
        };
        store.jobSources.push(created);
        recordAudit(user, "admin.job_source_created", "job_source", created.id, { name: created.name });
        return NextResponse.json(created, { status: 201 });
      }
    }

    const adminSourceToggle = path.match(/^\/admin\/job-sources\/([^/]+)\/toggle$/);
    if (adminSourceToggle && method === "POST") {
      const src = store.jobSources.find((s) => s.id === adminSourceToggle[1]);
      if (!src) return jsonError("Job source not found.", 404);
      src.is_active = !src.is_active;
      recordAudit(user, "admin.job_source_toggle", "job_source", src.id, { is_active: src.is_active });
      return NextResponse.json(src);
    }

    if (path === "/admin/job-sources/sync-feeds" && method === "POST") {
      const countryCode = req.nextUrl.searchParams.get("country") || "in";
      return NextResponse.json(await syncMarketFeedsInStore(user, countryCode));
    }

    if (path === "/admin/company-boards") {
      if (method === "GET") return NextResponse.json(store.companyBoards);
      if (method === "POST") {
        const body = await parseJsonBody<{
          company_name?: string;
          ats_provider?: string;
          ats_identifier?: string;
          career_page_url?: string;
          country?: string;
        }>(req);
        if (!body.company_name || !body.ats_provider || !body.ats_identifier) {
          return jsonError("company_name, ats_provider, and ats_identifier are required.", 422);
        }
        const board: CompanyBoardItem = {
          id: `brd-${crypto.randomUUID()}`,
          company_name: body.company_name,
          ats_provider: body.ats_provider,
          ats_identifier: body.ats_identifier,
          career_page_url: body.career_page_url || null,
          country: body.country || "Worldwide Remote",
          integration_status: "active",
          last_successful_collection_at: null,
          last_error: null,
        };
        store.companyBoards.push(board);
        recordAudit(user, "admin.board_registered", "company_board", board.id, {
          company_name: board.company_name,
          ats_provider: board.ats_provider,
        });
        return NextResponse.json(board, { status: 201 });
      }
    }

    const adminBoardToggle = path.match(/^\/admin\/company-boards\/([^/]+)\/toggle$/);
    if (adminBoardToggle && method === "POST") {
      const board = store.companyBoards.find((b) => b.id === adminBoardToggle[1]);
      if (!board) return jsonError("Company board not found.", 404);
      board.integration_status = board.integration_status === "active" ? "disabled" : "active";
      recordAudit(user, "admin.board_toggle", "company_board", board.id, {
        integration_status: board.integration_status,
      });
      return NextResponse.json(board);
    }

    if (path === "/admin/company-boards/sync-all" && method === "POST") {
      const results = [];
      for (const board of store.companyBoards.filter((b) => b.integration_status === "active")) {
        results.push(await syncCompanyBoardInStore(board, user));
      }
      return NextResponse.json(results);
    }

    const adminBoardSync = path.match(/^\/admin\/company-boards\/([^/]+)\/sync$/);
    if (adminBoardSync && method === "POST") {
      const board = store.companyBoards.find((b) => b.id === adminBoardSync[1]);
      if (!board) return jsonError("Company board not found.", 404);
      return NextResponse.json(await syncCompanyBoardInStore(board, user));
    }

    if (path === "/admin/countries" && method === "GET") {
      return NextResponse.json(store.countries);
    }

    const adminCountryToggle = path.match(/^\/admin\/countries\/([^/]+)\/toggle$/);
    if (adminCountryToggle && method === "POST") {
      const country = store.countries.find((c) => c.code === adminCountryToggle[1]);
      if (!country) return jsonError("Country not found.", 404);
      country.is_active = !country.is_active;
      recordAudit(user, "admin.country_toggle", "country", country.code, { is_active: country.is_active });
      return NextResponse.json(country);
    }

    if (path === "/admin/audit-logs" && method === "GET") {
      return NextResponse.json(store.auditLogs.slice(0, 50));
    }
  }

  return jsonError(`Endpoint ${method} ${path} not found.`, 404);
}

export async function OPTIONS(req: NextRequest) {
  return applyCorsHeaders(req, new NextResponse(null, { status: 204 }));
}

export async function GET(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return applyCorsHeaders(req, await handleRequest(req, context));
}

export async function POST(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return applyCorsHeaders(req, await handleRequest(req, context));
}

export async function PUT(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return applyCorsHeaders(req, await handleRequest(req, context));
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  return applyCorsHeaders(req, await handleRequest(req, context));
}
