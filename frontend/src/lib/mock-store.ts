import crypto from "node:crypto";
import fs from "node:fs";
import type {
  ApplicationItem,
  AuditLogItem,
  CandidatePreferences,
  CandidateProfile,
  CareerPagePreparationResult,
  CompanyBoardItem,
  CompanyProfile,
  EmailConnectionItem,
  InterviewFeedbackOutput,
  InterviewPrepOutput,
  JobListing,
  JobMatchItem,
  JobSourceItem,
  NotificationItem,
  NotificationPreference,
  PreparedFormField,
  ResumeExtraction,
  ResumeItem,
  SupportedCountry,
  SyncResultItem,
  TokenResponse,
  User,
  UserRole,
} from "@/types";

const STORE_SNAPSHOT_PATH = "/tmp/globalhire-store-v2.json";

export interface StoredUser extends User {
  passwordHash: string;
}

export interface StoredResume extends ResumeItem {
  userId: string;
}

export interface StoredApplication extends ApplicationItem {
  userId: string;
}

interface GlobalStore {
  users: Map<string, StoredUser>;
  usersByEmail: Map<string, string>;
  accessTokens: Map<string, string>;
  refreshTokens: Map<string, string>;
  resetTokens: Map<string, string>;
  profiles: Map<string, CandidateProfile>;
  preferences: Map<string, CandidatePreferences>;
  companies: Map<string, CompanyProfile>;
  countries: SupportedCountry[];
  jobs: JobListing[];
  savedJobs: Map<string, Set<string>>;
  recentlyViewed: Map<string, string[]>;
  resumes: Map<string, StoredResume>;
  applications: Map<string, StoredApplication>;
  emailConnections: Map<string, EmailConnectionItem[]>;
  notifications: Map<string, NotificationItem[]>;
  notificationPrefs: Map<string, NotificationPreference>;
  jobSources: JobSourceItem[];
  companyBoards: CompanyBoardItem[];
  auditLogs: AuditLogItem[];
}

const DEFAULT_COUNTRIES: SupportedCountry[] = [
  { id: "c-in", code: "IN", name: "India", default_currency: "INR", is_remote_region: false, is_active: true },
  { id: "c-us", code: "US", name: "United States", default_currency: "USD", is_remote_region: false, is_active: true },
  { id: "c-uk", code: "UK", name: "United Kingdom", default_currency: "GBP", is_remote_region: false, is_active: true },
  { id: "c-ca", code: "CA", name: "Canada", default_currency: "CAD", is_remote_region: false, is_active: true },
  { id: "c-de", code: "DE", name: "Germany", default_currency: "EUR", is_remote_region: false, is_active: true },
  { id: "c-nl", code: "NL", name: "Netherlands", default_currency: "EUR", is_remote_region: false, is_active: true },
  { id: "c-au", code: "AU", name: "Australia", default_currency: "AUD", is_remote_region: false, is_active: true },
  { id: "c-sg", code: "SG", name: "Singapore", default_currency: "SGD", is_remote_region: false, is_active: true },
  { id: "c-ae", code: "AE", name: "UAE", default_currency: "AED", is_remote_region: false, is_active: true },
  { id: "c-remote", code: "REMOTE", name: "Worldwide Remote", default_currency: "USD", is_remote_region: true, is_active: true },
];

const SEEDED_JOBS: JobListing[] = [
  {
    id: "job-1",
    company_id: "comp-1",
    title: "Senior Full-Stack Engineer (TypeScript & Python)",
    company_name: "Northstar Cloud",
    description:
      "Build scalable distributed web applications using TypeScript, React, Next.js, Python, FastAPI, and PostgreSQL. You will collaborate across product and infrastructure teams to deliver high-reliability APIs and intuitive user workflows.",
    location: "San Francisco, CA, United States",
    country: "United States",
    city: "San Francisco",
    salary_min: 155000,
    salary_max: 205000,
    salary_currency: "USD",
    employment_type: "full_time",
    workplace_type: "hybrid",
    required_skills: ["TypeScript", "React", "Next.js", "Python", "PostgreSQL", "Docker"],
    preferred_skills: ["FastAPI", "Redis", "Kubernetes"],
    experience_min_years: 4,
    experience_max_years: 9,
    education_requirements: "Bachelor's degree in Computer Science or equivalent experience",
    visa_sponsorship: true,
    source_name: "greenhouse",
    source_job_id: "gh-84210",
    original_job_url: "https://boards.greenhouse.io/northstarcloud/jobs/84210",
    application_url: "https://boards.greenhouse.io/northstarcloud/jobs/84210#app",
    published_at: "2026-12-18T10:00:00Z",
    status: "active",
    created_at: "2026-12-18T10:00:00Z",
  },
  {
    id: "job-2",
    company_id: "comp-2",
    title: "Applied AI / ML Platform Engineer",
    company_name: "VectorForge AI",
    description:
      "Design semantic search and RAG pipelines backed by pgvector, Python, and local LLM inference engines. Experience with embeddings, prompt evaluation, and high-throughput async APIs required.",
    location: "London, United Kingdom",
    country: "United Kingdom",
    city: "London",
    salary_min: 85000,
    salary_max: 115000,
    salary_currency: "GBP",
    employment_type: "full_time",
    workplace_type: "remote",
    required_skills: ["Python", "FastAPI", "PostgreSQL", "Machine Learning", "Docker"],
    preferred_skills: ["PyTorch", "Redis", "TypeScript"],
    experience_min_years: 3,
    experience_max_years: 7,
    education_requirements: "BSc/MSc in CS, AI, or related quantitative field",
    visa_sponsorship: true,
    source_name: "lever",
    source_job_id: "lv-31902",
    original_job_url: "https://jobs.lever.co/vectorforge/31902",
    application_url: "https://jobs.lever.co/vectorforge/31902/apply",
    published_at: "2026-12-19T08:30:00Z",
    status: "active",
    created_at: "2026-12-19T08:30:00Z",
  },
  {
    id: "job-3",
    company_id: "comp-3",
    title: "Staff Frontend Engineer - Design Systems & Next.js",
    company_name: "FinBridge Global",
    description:
      "Lead frontend architecture across global payment dashboards using React, Next.js, TypeScript, and Tailwind CSS. Focus on accessibility, performance optimization, and developer experience.",
    location: "Remote (Worldwide)",
    country: "Worldwide Remote",
    city: null,
    salary_min: 140000,
    salary_max: 185000,
    salary_currency: "USD",
    employment_type: "full_time",
    workplace_type: "remote",
    required_skills: ["React", "Next.js", "TypeScript", "Tailwind CSS", "GraphQL"],
    preferred_skills: ["Node.js", "Playwright", "CI/CD"],
    experience_min_years: 5,
    experience_max_years: 10,
    education_requirements: null,
    visa_sponsorship: false,
    source_name: "ashby",
    source_job_id: "ab-55912",
    original_job_url: "https://jobs.ashbyhq.com/finbridge/55912",
    application_url: "https://jobs.ashbyhq.com/finbridge/55912/application",
    published_at: "2026-12-20T09:15:00Z",
    status: "active",
    created_at: "2026-12-20T09:15:00Z",
  },
  {
    id: "job-4",
    company_id: "comp-4",
    title: "Backend Engineer - Distributed Systems",
    company_name: "Helios Pay",
    description:
      "Architect resilient financial APIs in Python, Go, and PostgreSQL. Own observability, automated testing, and zero-downtime database migrations across multi-region clusters.",
    location: "Berlin, Germany",
    country: "Germany",
    city: "Berlin",
    salary_min: 75000,
    salary_max: 102000,
    salary_currency: "EUR",
    employment_type: "full_time",
    workplace_type: "hybrid",
    required_skills: ["Python", "PostgreSQL", "Docker", "Kubernetes", "REST APIs"],
    preferred_skills: ["Go", "Kafka", "Terraform"],
    experience_min_years: 3,
    experience_max_years: 8,
    education_requirements: "Computer Science degree or equivalent production experience",
    visa_sponsorship: true,
    source_name: "greenhouse",
    source_job_id: "gh-77312",
    original_job_url: "https://boards.greenhouse.io/heliospay/jobs/77312",
    application_url: "https://boards.greenhouse.io/heliospay/jobs/77312#app",
    published_at: "2026-12-17T14:00:00Z",
    status: "active",
    created_at: "2026-12-17T14:00:00Z",
  },
  {
    id: "job-5",
    company_id: "comp-5",
    title: "Software Engineer II - Cloud Data",
    company_name: "Meridian Analytics",
    description:
      "Build ingestion pipelines and developer APIs in Python, SQL, AWS, and React. Work closely with enterprise customers across APAC to deliver real-time reporting.",
    location: "Bengaluru, India",
    country: "India",
    city: "Bengaluru",
    salary_min: 2400000,
    salary_max: 3800000,
    salary_currency: "INR",
    employment_type: "full_time",
    workplace_type: "hybrid",
    required_skills: ["Python", "SQL", "AWS", "React", "Docker"],
    preferred_skills: ["TypeScript", "Snowflake", "Airflow"],
    experience_min_years: 2,
    experience_max_years: 5,
    education_requirements: "B.Tech / B.E. in Computer Science or related field",
    visa_sponsorship: false,
    source_name: "lever",
    source_job_id: "lv-90821",
    original_job_url: "https://jobs.lever.co/meridian/90821",
    application_url: "https://jobs.lever.co/meridian/90821/apply",
    published_at: "2026-12-19T12:00:00Z",
    status: "active",
    created_at: "2026-12-19T12:00:00Z",
  },
  {
    id: "job-6",
    company_id: "comp-6",
    title: "Product Engineer (Node.js & React)",
    company_name: "HarborWorks",
    description:
      "Ship end-to-end product features in TypeScript, Node.js, React, and PostgreSQL. Great fit for pragmatic generalists who enjoy talking to users and shipping fast.",
    location: "Toronto, Canada",
    country: "Canada",
    city: "Toronto",
    salary_min: 120000,
    salary_max: 155000,
    salary_currency: "CAD",
    employment_type: "full_time",
    workplace_type: "remote",
    required_skills: ["TypeScript", "Node.js", "React", "PostgreSQL", "Git"],
    preferred_skills: ["Next.js", "Tailwind CSS", "Redis"],
    experience_min_years: 2,
    experience_max_years: 6,
    education_requirements: null,
    visa_sponsorship: true,
    source_name: "ashby",
    source_job_id: "ab-11294",
    original_job_url: "https://jobs.ashbyhq.com/harborworks/11294",
    application_url: "https://jobs.ashbyhq.com/harborworks/11294/application",
    published_at: "2026-12-16T16:45:00Z",
    status: "active",
    created_at: "2026-12-16T16:45:00Z",
  },
  {
    id: "job-7",
    company_id: "comp-7",
    title: "Platform Security & DevOps Engineer",
    company_name: "Aegis Labs",
    description:
      "Harden cloud infrastructure across AWS and Kubernetes, automate CI/CD security checks, and build internal tooling in Python and Go.",
    location: "Singapore",
    country: "Singapore",
    city: "Singapore",
    salary_min: 110000,
    salary_max: 150000,
    salary_currency: "SGD",
    employment_type: "full_time",
    workplace_type: "on_site",
    required_skills: ["AWS", "Kubernetes", "Docker", "Terraform", "Python"],
    preferred_skills: ["Go", "Linux", "CI/CD"],
    experience_min_years: 3,
    experience_max_years: 7,
    education_requirements: "Bachelor's in CS or Cybersecurity",
    visa_sponsorship: true,
    source_name: "greenhouse",
    source_job_id: "gh-62019",
    original_job_url: "https://boards.greenhouse.io/aegislabs/jobs/62019",
    application_url: "https://boards.greenhouse.io/aegislabs/jobs/62019#app",
    published_at: "2026-12-15T07:00:00Z",
    status: "active",
    created_at: "2026-12-15T07:00:00Z",
  },
  {
    id: "job-8",
    company_id: "comp-8",
    title: "Full-Stack Developer (Contract)",
    company_name: "Kestrel Digital",
    description:
      "6-month contract supporting enterprise portal modernization using Next.js, TypeScript, Tailwind CSS, and REST APIs.",
    location: "Amsterdam, Netherlands",
    country: "Netherlands",
    city: "Amsterdam",
    salary_min: 80000,
    salary_max: 98000,
    salary_currency: "EUR",
    employment_type: "contract",
    workplace_type: "hybrid",
    required_skills: ["Next.js", "TypeScript", "React", "Tailwind CSS"],
    preferred_skills: ["Node.js", "PostgreSQL"],
    experience_min_years: 2,
    experience_max_years: 6,
    education_requirements: null,
    visa_sponsorship: false,
    source_name: "lever",
    source_job_id: "lv-44510",
    original_job_url: "https://jobs.lever.co/kestreldigital/44510",
    application_url: "https://jobs.lever.co/kestreldigital/44510/apply",
    published_at: "2026-12-14T11:20:00Z",
    status: "active",
    created_at: "2026-12-14T11:20:00Z",
  },
  {
    id: "job-9",
    company_id: "comp-9",
    title: "Cloud Infrastructure Lead",
    company_name: "DesertPeak Tech",
    description:
      "Lead multi-cloud reliability and Kubernetes operations for enterprise fintech workloads in Dubai and EMEA.",
    location: "Dubai, UAE",
    country: "UAE",
    city: "Dubai",
    salary_min: 280000,
    salary_max: 360000,
    salary_currency: "AED",
    employment_type: "full_time",
    workplace_type: "hybrid",
    required_skills: ["AWS", "Kubernetes", "Terraform", "Docker", "CI/CD"],
    preferred_skills: ["Python", "Go"],
    experience_min_years: 5,
    experience_max_years: 10,
    education_requirements: "Bachelor's in Engineering or Computer Science",
    visa_sponsorship: true,
    source_name: "ashby",
    source_job_id: "ab-33210",
    original_job_url: "https://jobs.ashbyhq.com/desertpeak/33210",
    application_url: "https://jobs.ashbyhq.com/desertpeak/33210/application",
    published_at: "2026-12-13T10:00:00Z",
    status: "active",
    created_at: "2026-12-13T10:00:00Z",
  },
  {
    id: "job-10",
    company_id: "comp-10",
    title: "Frontend Platform Engineer",
    company_name: "SouthernCross AI",
    description:
      "Build high-performance web applications in React, TypeScript, and Next.js for scientific analytics across Australia and APAC.",
    location: "Sydney, Australia",
    country: "Australia",
    city: "Sydney",
    salary_min: 145000,
    salary_max: 185000,
    salary_currency: "AUD",
    employment_type: "full_time",
    workplace_type: "hybrid",
    required_skills: ["React", "TypeScript", "Next.js", "Tailwind CSS", "REST APIs"],
    preferred_skills: ["Python", "GraphQL"],
    experience_min_years: 3,
    experience_max_years: 7,
    education_requirements: null,
    visa_sponsorship: true,
    source_name: "greenhouse",
    source_job_id: "gh-51004",
    original_job_url: "https://boards.greenhouse.io/southerncross/jobs/51004",
    application_url: "https://boards.greenhouse.io/southerncross/jobs/51004#app",
    published_at: "2026-12-12T06:00:00Z",
    status: "active",
    created_at: "2026-12-12T06:00:00Z",
  },
];

function hashPassword(password: string): string {
  return crypto.createHash("sha256").update(`globalhire:${password}`).digest("hex");
}

function nowIso(): string {
  return new Date().toISOString();
}

export function saveStoreSnapshot(store: GlobalStore): void {
  try {
    const serializable = {
      users: Array.from(store.users.entries()),
      usersByEmail: Array.from(store.usersByEmail.entries()),
      accessTokens: Array.from(store.accessTokens.entries()),
      refreshTokens: Array.from(store.refreshTokens.entries()),
      resetTokens: Array.from(store.resetTokens.entries()),
      profiles: Array.from(store.profiles.entries()),
      preferences: Array.from(store.preferences.entries()),
      companies: Array.from(store.companies.entries()),
      countries: store.countries,
      jobs: store.jobs,
      savedJobs: Array.from(store.savedJobs.entries()).map(([k, v]) => [k, Array.from(v)]),
      recentlyViewed: Array.from(store.recentlyViewed.entries()),
      resumes: Array.from(store.resumes.entries()),
      applications: Array.from(store.applications.entries()),
      emailConnections: Array.from(store.emailConnections.entries()),
      notifications: Array.from(store.notifications.entries()),
      notificationPrefs: Array.from(store.notificationPrefs.entries()),
      jobSources: store.jobSources,
      companyBoards: store.companyBoards,
      auditLogs: store.auditLogs.slice(0, 200),
    };
    fs.writeFileSync(STORE_SNAPSHOT_PATH, JSON.stringify(serializable), "utf8");
  } catch {
    // Ignore filesystem errors in read-only or restricted environments
  }
}

function loadStoreSnapshot(): GlobalStore | null {
  try {
    if (!fs.existsSync(STORE_SNAPSHOT_PATH)) return null;
    const raw = JSON.parse(fs.readFileSync(STORE_SNAPSHOT_PATH, "utf8"));
    return {
      users: new Map(raw.users || []),
      usersByEmail: new Map(raw.usersByEmail || []),
      accessTokens: new Map(raw.accessTokens || []),
      refreshTokens: new Map(raw.refreshTokens || []),
      resetTokens: new Map(raw.resetTokens || []),
      profiles: new Map(raw.profiles || []),
      preferences: new Map(raw.preferences || []),
      companies: new Map(raw.companies || []),
      countries: raw.countries || DEFAULT_COUNTRIES,
      jobs: raw.jobs || SEEDED_JOBS,
      savedJobs: new Map(
        (raw.savedJobs || []).map(([k, v]: [string, string[]]) => [k, new Set(v)])
      ),
      recentlyViewed: new Map(raw.recentlyViewed || []),
      resumes: new Map(raw.resumes || []),
      applications: new Map(raw.applications || []),
      emailConnections: new Map(raw.emailConnections || []),
      notifications: new Map(raw.notifications || []),
      notificationPrefs: new Map(raw.notificationPrefs || []),
      jobSources: (() => {
        const list: JobSourceItem[] = raw.jobSources || [];
        const extras: JobSourceItem[] = [
          {
            id: "src-remotive",
            name: "Remotive Remote Jobs API",
            source_type: "remotive",
            base_url: "https://remotive.com/api/remote-jobs",
            is_active: true,
            rate_limit_per_minute: 2,
            created_at: nowIso(),
          },
          {
            id: "src-arbeitnow",
            name: "Arbeitnow Public Job Board",
            source_type: "arbeitnow",
            base_url: "https://www.arbeitnow.com/api/job-board-api",
            is_active: true,
            rate_limit_per_minute: 30,
            created_at: nowIso(),
          },
          {
            id: "src-himalayas",
            name: "Himalayas Remote Jobs API",
            source_type: "himalayas",
            base_url: "https://himalayas.app/jobs/api",
            is_active: true,
            rate_limit_per_minute: 30,
            created_at: nowIso(),
          },
          {
            id: "src-adzuna",
            name: "Adzuna India & Global API",
            source_type: "adzuna",
            base_url: "https://api.adzuna.com/v1/api/jobs",
            is_active: true,
            rate_limit_per_minute: 30,
            created_at: nowIso(),
          },
        ];
        for (const ext of extras) {
          if (!list.some((s) => s.source_type === ext.source_type)) list.push(ext);
        }
        return list;
      })(),
      companyBoards: raw.companyBoards || [],
      auditLogs: raw.auditLogs || [],
    };
  } catch {
    return null;
  }
}

function initStore(): GlobalStore {
  const fromDisk = loadStoreSnapshot();
  if (fromDisk) return fromDisk;

  const store: GlobalStore = {
    users: new Map(),
    usersByEmail: new Map(),
    accessTokens: new Map(),
    refreshTokens: new Map(),
    resetTokens: new Map(),
    profiles: new Map(),
    preferences: new Map(),
    companies: new Map(),
    countries: DEFAULT_COUNTRIES,
    jobs: [...SEEDED_JOBS],
    savedJobs: new Map(),
    recentlyViewed: new Map(),
    resumes: new Map(),
    applications: new Map(),
    emailConnections: new Map(),
    notifications: new Map(),
    notificationPrefs: new Map(),
    jobSources: [
      {
        id: "src-gh",
        name: "Greenhouse Public Boards",
        source_type: "greenhouse",
        base_url: "https://boards-api.greenhouse.io/v1",
        is_active: true,
        rate_limit_per_minute: 60,
        created_at: nowIso(),
      },
      {
        id: "src-lv",
        name: "Lever Postings API",
        source_type: "lever",
        base_url: "https://api.lever.co/v0/postings",
        is_active: true,
        rate_limit_per_minute: 60,
        created_at: nowIso(),
      },
      {
        id: "src-ab",
        name: "Ashby Public Job Board",
        source_type: "ashby",
        base_url: "https://api.ashbyhq.com/posting-api",
        is_active: true,
        rate_limit_per_minute: 45,
        created_at: nowIso(),
      },
      {
        id: "src-remotive",
        name: "Remotive Remote Jobs API",
        source_type: "remotive",
        base_url: "https://remotive.com/api/remote-jobs",
        is_active: true,
        rate_limit_per_minute: 2,
        created_at: nowIso(),
      },
      {
        id: "src-arbeitnow",
        name: "Arbeitnow Public Job Board",
        source_type: "arbeitnow",
        base_url: "https://www.arbeitnow.com/api/job-board-api",
        is_active: true,
        rate_limit_per_minute: 30,
        created_at: nowIso(),
      },
      {
        id: "src-himalayas",
        name: "Himalayas Remote Jobs API",
        source_type: "himalayas",
        base_url: "https://himalayas.app/jobs/api",
        is_active: true,
        rate_limit_per_minute: 30,
        created_at: nowIso(),
      },
      {
        id: "src-adzuna",
        name: "Adzuna India & Global API",
        source_type: "adzuna",
        base_url: "https://api.adzuna.com/v1/api/jobs",
        is_active: true,
        rate_limit_per_minute: 30,
        created_at: nowIso(),
      },
    ],
    companyBoards: [
      {
        id: "brd-1",
        company_name: "Northstar Cloud",
        ats_provider: "greenhouse",
        ats_identifier: "northstarcloud",
        career_page_url: "https://boards.greenhouse.io/northstarcloud",
        country: "United States",
        integration_status: "active",
        last_successful_collection_at: nowIso(),
        last_error: null,
      },
      {
        id: "brd-2",
        company_name: "VectorForge AI",
        ats_provider: "lever",
        ats_identifier: "vectorforge",
        career_page_url: "https://jobs.lever.co/vectorforge",
        country: "United Kingdom",
        integration_status: "active",
        last_successful_collection_at: nowIso(),
        last_error: null,
      },
      {
        id: "brd-3",
        company_name: "FinBridge Global",
        ats_provider: "ashby",
        ats_identifier: "finbridge",
        career_page_url: "https://jobs.ashbyhq.com/finbridge",
        country: "Worldwide Remote",
        integration_status: "active",
        last_successful_collection_at: nowIso(),
        last_error: null,
      },
    ],
    auditLogs: [],
  };

  // Seed Candidate
  const candId = "user-demo-candidate";
  store.users.set(candId, {
    id: candId,
    email: "candidate@globalhire.ai",
    full_name: "Alex Rivera",
    role: "candidate",
    is_active: true,
    is_verified: true,
    created_at: nowIso(),
    passwordHash: hashPassword("password123"),
  });
  store.usersByEmail.set("candidate@globalhire.ai", candId);
  store.profiles.set(candId, {
    id: "prof-demo",
    user_id: candId,
    headline: "Senior Full-Stack Engineer",
    summary:
      "Full-stack software engineer with 5 years of experience building scalable web apps with TypeScript, React, Next.js, Python, and PostgreSQL.",
    phone: "+1-415-555-0192",
    current_country: "United States",
    current_city: "San Francisco",
    total_experience_years: 5,
    technical_skills: ["TypeScript", "React", "Next.js", "Python", "PostgreSQL", "Docker"],
    soft_skills: ["Technical Leadership", "Cross-functional Collaboration"],
    education: [{ degree: "B.S. Computer Science", institution: "State University" }],
    experience: [{ title: "Senior Software Engineer", company: "CloudScale Inc.", years: 3 }],
    certifications: ["AWS Solutions Architect"],
    projects: [],
    preferred_roles: ["Full-Stack Engineer", "Senior Software Engineer", "Frontend Engineer"],
    linkedin_url: "https://linkedin.com/in/alexrivera",
    github_url: "https://github.com/alexrivera",
    portfolio_url: null,
    created_at: nowIso(),
    updated_at: nowIso(),
  });
  store.preferences.set(candId, {
    id: "pref-demo",
    candidate_id: "prof-demo",
    preferred_countries: ["US", "UK", "REMOTE"],
    preferred_cities: ["San Francisco", "London"],
    workplace_types: ["remote", "hybrid"],
    employment_types: ["full_time"],
    expected_salary_min: 140000,
    expected_salary_max: 200000,
    salary_currency: "USD",
    open_to_relocation: true,
    requires_visa_sponsorship: false,
    work_authorizations: ["US"],
    notice_period_days: 14,
  });
  store.notifications.set(candId, [
    {
      id: "notif-welcome",
      user_id: candId,
      category: "system",
      title: "Welcome to GlobalHire AI",
      message: "Your workspace is ready. Explore recommended jobs or upload your resume to refine your matches.",
      link: "/dashboard/recommended",
      is_read: false,
      read_at: null,
      created_at: nowIso(),
    },
  ]);

  // Seed Recruiter
  const recId = "user-demo-recruiter";
  store.users.set(recId, {
    id: recId,
    email: "recruiter@globalhire.ai",
    full_name: "Maya Lin",
    role: "recruiter",
    is_active: true,
    is_verified: true,
    created_at: nowIso(),
    passwordHash: hashPassword("password123"),
  });
  store.usersByEmail.set("recruiter@globalhire.ai", recId);
  store.companies.set(recId, {
    id: "comp-1",
    owner_user_id: recId,
    name: "Northstar Cloud",
    website: "https://northstarcloud.example.com",
    career_page_url: "https://boards.greenhouse.io/northstarcloud",
    country: "United States",
    industry: "Cloud Infrastructure",
    description: "Developer-first cloud infrastructure and distributed telemetry platform.",
    created_at: nowIso(),
    updated_at: nowIso(),
  });

  // Seed Admin
  const adminId = "user-demo-admin";
  store.users.set(adminId, {
    id: adminId,
    email: "admin@globalhire.ai",
    full_name: "Platform Admin",
    role: "admin",
    is_active: true,
    is_verified: true,
    created_at: nowIso(),
    passwordHash: hashPassword("password123"),
  });
  store.usersByEmail.set("admin@globalhire.ai", adminId);

  store.auditLogs.push({
    id: "audit-seed-1",
    user_id: adminId,
    user_email: "admin@globalhire.ai",
    action: "platform.initialized",
    resource_type: "system",
    resource_id: null,
    details: { seeded_jobs: SEEDED_JOBS.length, countries: DEFAULT_COUNTRIES.length },
    created_at: nowIso(),
  });

  saveStoreSnapshot(store);
  return store;
}

const g = globalThis as unknown as { __globalhireStore?: GlobalStore };
export function getStore(): GlobalStore {
  if (!g.__globalhireStore) {
    g.__globalhireStore = initStore();
  }
  return g.__globalhireStore;
}

export function recordAudit(
  user: StoredUser | null,
  action: string,
  resourceType: string,
  resourceId: string | null = null,
  details: Record<string, unknown> = {}
) {
  const store = getStore();
  store.auditLogs.unshift({
    id: `audit-${crypto.randomUUID()}`,
    user_id: user?.id ?? null,
    user_email: user?.email ?? null,
    action,
    resource_type: resourceType,
    resource_id: resourceId,
    details,
    created_at: nowIso(),
  });
  if (store.auditLogs.length > 200) {
    store.auditLogs.length = 200;
  }
  saveStoreSnapshot(store);
}

export function sanitizeUser(user: StoredUser): User {
  const { passwordHash: _ignored, ...safe } = user;
  void _ignored;
  return safe;
}

export function issueTokens(user: StoredUser): TokenResponse {
  const store = getStore();
  const accessToken = `gh_acc_${crypto.randomUUID()}`;
  const refreshToken = `gh_ref_${crypto.randomUUID()}`;
  store.accessTokens.set(accessToken, user.id);
  store.refreshTokens.set(refreshToken, user.id);
  saveStoreSnapshot(store);
  return {
    access_token: accessToken,
    refresh_token: refreshToken,
    token_type: "bearer",
    expires_in: 3600,
    user: sanitizeUser(user),
  };
}

export function registerUser(
  email: string,
  password: string,
  fullName: string,
  role: UserRole = "candidate"
): TokenResponse | { error: string; status: number } {
  const store = getStore();
  const normalizedEmail = email.trim().toLowerCase();
  if (store.usersByEmail.has(normalizedEmail)) {
    return { error: "An account with this email already exists.", status: 409 };
  }
  const id = `user-${crypto.randomUUID()}`;
  const created: StoredUser = {
    id,
    email: normalizedEmail,
    full_name: fullName.trim() || "User",
    role,
    is_active: true,
    is_verified: true,
    created_at: nowIso(),
    passwordHash: hashPassword(password),
  };
  store.users.set(id, created);
  store.usersByEmail.set(normalizedEmail, id);
  if (role === "candidate") {
    getOrCreateProfile(id);
    getOrCreatePreferences(id);
    store.notifications.set(id, [
      {
        id: `notif-${crypto.randomUUID()}`,
        user_id: id,
        category: "system",
        title: "Account created",
        message: "Complete your profile or upload a resume to get personalized job recommendations.",
        link: "/dashboard/profile",
        is_read: false,
        read_at: null,
        created_at: nowIso(),
      },
    ]);
  }
  recordAudit(created, "auth.register", "user", id, { role });
  return issueTokens(created);
}

export function loginUser(
  email: string,
  password: string
): TokenResponse | { error: string; status: number } {
  const store = getStore();
  const normalizedEmail = email.trim().toLowerCase();
  const userId = store.usersByEmail.get(normalizedEmail);
  if (!userId) {
    return { error: "Invalid email or password.", status: 401 };
  }
  const user = store.users.get(userId);
  if (!user || user.passwordHash !== hashPassword(password)) {
    return { error: "Invalid email or password.", status: 401 };
  }
  if (!user.is_active) {
    return { error: "Your account has been deactivated by an administrator.", status: 403 };
  }
  recordAudit(user, "auth.login", "user", user.id);
  return issueTokens(user);
}

export function requestPasswordReset(email: string): string | null {
  const store = getStore();
  const userId = store.usersByEmail.get(email.trim().toLowerCase());
  if (!userId) return null;
  const token = `rst_${crypto.randomBytes(12).toString("hex")}`;
  store.resetTokens.set(token, userId);
  saveStoreSnapshot(store);
  return token;
}

export function resetPasswordWithToken(token: string, newPassword: string): boolean {
  const store = getStore();
  const userId = store.resetTokens.get(token);
  if (!userId) return false;
  const user = store.users.get(userId);
  if (!user) return false;
  user.passwordHash = hashPassword(newPassword);
  store.resetTokens.delete(token);
  recordAudit(user, "auth.password_reset", "user", user.id);
  return true;
}

export function getUserFromAuthHeader(authHeader: string | null): StoredUser | null {
  if (!authHeader || !authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  const store = getStore();
  const userId = store.accessTokens.get(token);
  if (!userId) return null;
  const user = store.users.get(userId) ?? null;
  if (user && !user.is_active) return null;
  return user;
}

export function getOrCreateProfile(userId: string): CandidateProfile {
  const store = getStore();
  const existing = store.profiles.get(userId);
  if (existing) return existing;
  const created: CandidateProfile = {
    id: `prof-${crypto.randomUUID()}`,
    user_id: userId,
    headline: null,
    summary: null,
    phone: null,
    current_country: null,
    current_city: null,
    total_experience_years: null,
    technical_skills: [],
    soft_skills: [],
    education: [],
    experience: [],
    certifications: [],
    projects: [],
    preferred_roles: [],
    linkedin_url: null,
    github_url: null,
    portfolio_url: null,
    created_at: nowIso(),
    updated_at: nowIso(),
  };
  store.profiles.set(userId, created);
  saveStoreSnapshot(store);
  return created;
}

export function getOrCreatePreferences(userId: string): CandidatePreferences {
  const store = getStore();
  const existing = store.preferences.get(userId);
  if (existing) return existing;
  const profile = getOrCreateProfile(userId);
  const created: CandidatePreferences = {
    id: `pref-${crypto.randomUUID()}`,
    candidate_id: profile.id,
    preferred_countries: [],
    preferred_cities: [],
    workplace_types: ["remote", "hybrid"],
    employment_types: ["full_time"],
    expected_salary_min: null,
    expected_salary_max: null,
    salary_currency: "USD",
    open_to_relocation: false,
    requires_visa_sponsorship: false,
    work_authorizations: [],
    notice_period_days: null,
  };
  store.preferences.set(userId, created);
  saveStoreSnapshot(store);
  return created;
}

export function getOrCreateRecruiterCompany(user: StoredUser): CompanyProfile {
  const store = getStore();
  const existing = store.companies.get(user.id);
  if (existing) return existing;
  const created: CompanyProfile = {
    id: `comp-${crypto.randomUUID()}`,
    owner_user_id: user.id,
    name: `${user.full_name}'s Company`,
    website: null,
    career_page_url: null,
    country: "United States",
    industry: "Technology",
    description: null,
    created_at: nowIso(),
    updated_at: nowIso(),
  };
  store.companies.set(user.id, created);
  saveStoreSnapshot(store);
  return created;
}

const KNOWN_TECH_SKILLS = [
  "MERN",
  "MEAN",
  "MongoDB",
  "Express.js",
  "TypeScript",
  "JavaScript",
  "React",
  "Next.js",
  "Redux",
  "Angular",
  "Vue.js",
  "NestJS",
  "Node.js",
  "HTML",
  "CSS",
  "Python",
  "FastAPI",
  "Django",
  "PostgreSQL",
  "MySQL",
  "SQL",
  "Docker",
  "Kubernetes",
  "AWS",
  "GCP",
  "Azure",
  "Tailwind CSS",
  "GraphQL",
  "Microservices",
  "Redis",
  "Go",
  "Java",
  "Spring Boot",
  "Git",
  "CI/CD",
  "Terraform",
  "Machine Learning",
  "PyTorch",
  "REST APIs",
];

const KNOWN_SOFT_SKILLS = [
  "Communication",
  "Leadership",
  "Problem Solving",
  "Cross-functional Collaboration",
  "Mentoring",
  "Agile",
];

export function extractTextFromUploadedBuffer(buffer: Buffer, filename: string): {
  text: string;
  method: string;
} {
  const ext = filename.split(".").pop()?.toLowerCase() || "";
  const rawUtf8 = buffer.toString("utf8");

  if (ext === "txt" || ext === "md") {
    return { text: rawUtf8.trim() || "Empty text file.", method: "plain-text" };
  }

  const readableChunks = rawUtf8
    .replace(/<[^>]+>/g, " ")
    .match(/[A-Za-z0-9][A-Za-z0-9\s,.;:+\-#/()@]{4,}/g);
  const cleaned = (readableChunks || [])
    .filter((chunk) => !/^(obj|endobj|stream|endstream|xref|trailer|startxref)$/i.test(chunk.trim()))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length >= 40) {
    return {
      text: cleaned.slice(0, 6000),
      method: ext === "pdf" ? "pdf-text-fallback" : "docx-xml-fallback",
    };
  }

  return {
    text: `Uploaded resume file: ${filename} (${buffer.byteLength} bytes). Add or edit your extracted summary and skills below before confirming.`,
    method: `${ext || "file"}-metadata`,
  };
}

export function analyzeResumeText(resume: ResumeItem): ResumeExtraction {
  const text = resume.extracted_text || "";
  const lower = text.toLowerCase();

  const foundTech = KNOWN_TECH_SKILLS.filter((skill) =>
    lower.includes(skill.toLowerCase())
  );
  const technicalSkills =
    foundTech.length > 0
      ? foundTech
      : ["TypeScript", "React", "Python", "PostgreSQL", "Docker"];

  const foundSoft = KNOWN_SOFT_SKILLS.filter((skill) =>
    lower.includes(skill.toLowerCase())
  );
  const softSkills =
    foundSoft.length > 0 ? foundSoft : ["Communication", "Problem Solving"];

  const yearsMatch = text.match(/(\d+(?:\.\d+)?)\+?\s*(?:years|yrs)\s*(?:of\s*)?(?:experience)?/i);
  const years = yearsMatch ? Number(yearsMatch[1]) : 4;

  const suitableTitles = technicalSkills.some((s) => ["Python", "FastAPI", "PostgreSQL"].includes(s))
    ? ["Full-Stack Software Engineer", "Backend Engineer", "Applied AI Engineer"]
    : ["Frontend Engineer", "Full-Stack Developer", "Product Engineer"];

  const missingSkills = ["Kubernetes", "GraphQL", "Terraform"].filter(
    (s) => !technicalSkills.includes(s)
  );

  return {
    id: `ext-${crypto.randomUUID()}`,
    resume_id: resume.id,
    model_used: "local-analyzer",
    status: "completed",
    structured_data: {
      professional_summary:
        text.length > 80
          ? text.slice(0, 280).trim()
          : "Experienced software engineer focused on modern full-stack web applications and scalable backend APIs.",
      technical_skills: technicalSkills,
      soft_skills: softSkills,
      total_experience_years: years,
      preferred_job_roles: suitableTitles,
      education: [{ degree: "B.S. in Computer Science" }],
      experience: [{ title: suitableTitles[0], years }],
      certifications: [],
      projects: [],
    },
    ai_profile: {
      primary_skills: technicalSkills.slice(0, 4),
      secondary_skills: technicalSkills.slice(4),
      experience_level: years >= 5 ? "senior" : years >= 2 ? "mid-level" : "entry-level",
      suitable_job_titles: suitableTitles,
      missing_skills: missingSkills,
      potential_career_paths: [
        `Senior ${suitableTitles[0]}`,
        "Staff Software Architect",
        "Engineering Lead",
      ],
    },
    is_confirmed_by_candidate: false,
    error_message: null,
    created_at: nowIso(),
    updated_at: nowIso(),
  };
}

const COUNTRY_CODE_TO_NAME: Record<string, string> = {
  IN: "India",
  US: "United States",
  UK: "United Kingdom",
  CA: "Canada",
  DE: "Germany",
  NL: "Netherlands",
  AU: "Australia",
  SG: "Singapore",
  AE: "UAE",
  REMOTE: "Worldwide Remote",
};

function tokenize(text: string): Set<string> {
  return new Set(text.toLowerCase().match(/[a-z0-9+#.]{2,}/g) || []);
}

export function scoreJobForCandidate(
  profile: CandidateProfile,
  prefs: CandidatePreferences,
  job: JobListing
): JobMatchItem {
  const candSkills = new Set(
    [...profile.technical_skills, ...profile.soft_skills]
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
  const jobSkillsRaw = Array.from(
    new Set([...(job.required_skills || []), ...(job.preferred_skills || [])])
  );
  const matchingSkills: string[] = [];
  const missingSkills: string[] = [];

  for (const js of jobSkillsRaw) {
    if (candSkills.has(js.trim().toLowerCase())) {
      matchingSkills.push(js);
    } else {
      missingSkills.push(js);
    }
  }

  let skillsScore = 50;
  if (jobSkillsRaw.length > 0) {
    skillsScore = (matchingSkills.length / jobSkillsRaw.length) * 100;
  } else if (candSkills.size > 0) {
    const descTokens = tokenize(job.description);
    let overlap = 0;
    for (const sk of candSkills) {
      if (descTokens.has(sk)) overlap += 1;
    }
    skillsScore = Math.min(100, overlap * 20);
  }

  const candExp = profile.total_experience_years;
  let experienceScore = 50;
  let expCompat = "Experience years not specified in profile";
  if (candExp !== null && candExp !== undefined) {
    if (job.experience_min_years !== null && job.experience_min_years !== undefined) {
      if (candExp >= job.experience_min_years) {
        experienceScore = 100;
        expCompat = `Meets minimum ${job.experience_min_years} yrs (${candExp} yrs)`;
      } else {
        const ratio = Math.max(0, candExp / Math.max(job.experience_min_years, 0.5));
        experienceScore = Math.round(ratio * 850) / 10;
        expCompat = `Below ${job.experience_min_years} yrs requirement (${candExp} yrs)`;
      }
    } else {
      experienceScore = 80;
      expCompat = `${candExp} yrs experience`;
    }
  }

  const roleTokens = tokenize(`${profile.preferred_roles.join(" ")} ${profile.headline || ""}`);
  const titleTokens = tokenize(job.title);
  let roleOverlap = 0;
  for (const t of titleTokens) {
    if (roleTokens.has(t)) roleOverlap += 1;
  }
  const lexicalRole =
    titleTokens.size > 0 && roleTokens.size > 0 ? roleOverlap / titleTokens.size : 0.45;
  const roleScore = Math.round(Math.min(100, Math.max(35, lexicalRole * 100)) * 10) / 10;

  const educationScore = job.education_requirements
    ? profile.education.length > 0
      ? 90
      : 55
    : profile.education.length > 0
      ? 85
      : 70;

  const prefCountryNames = new Set(
    (prefs.preferred_countries || []).map((c) =>
      (COUNTRY_CODE_TO_NAME[c.toUpperCase()] || c).toLowerCase()
    )
  );
  const jobCountry = (job.country || "").toLowerCase();
  const countryMatch =
    prefCountryNames.size === 0 ||
    prefCountryNames.has(jobCountry) ||
    (prefCountryNames.has("worldwide remote") && job.workplace_type === "remote");
  const workplaceMatch =
    prefs.workplace_types.length === 0 || prefs.workplace_types.includes(job.workplace_type);

  let locationScore = 25;
  let locCompat = `Outside preferred countries/workplace (${job.location || job.country || "Unknown"})`;
  if (countryMatch && workplaceMatch) {
    locationScore = 100;
    locCompat = `Matches target market & ${job.workplace_type.replace("_", "-")} preference`;
  } else if (countryMatch || workplaceMatch || prefs.open_to_relocation) {
    locationScore = 70;
    locCompat = "Partial match (relocation or workplace flexibility)";
  }

  const otherParts: number[] = [];
  otherParts.push(
    prefs.employment_types.length === 0 || prefs.employment_types.includes(job.employment_type)
      ? 100
      : 30
  );
  if (prefs.expected_salary_min && job.salary_max) {
    otherParts.push(job.salary_max >= prefs.expected_salary_min ? 100 : 40);
  } else {
    otherParts.push(75);
  }
  if (prefs.requires_visa_sponsorship) {
    otherParts.push(job.visa_sponsorship === true ? 100 : job.visa_sponsorship === false ? 10 : 60);
  } else {
    otherParts.push(90);
  }
  const otherScore =
    Math.round((otherParts.reduce((a, b) => a + b, 0) / otherParts.length) * 10) / 10;

  const overall =
    Math.round(
      (skillsScore * 0.35 +
        experienceScore * 0.15 +
        roleScore * 0.2 +
        educationScore * 0.05 +
        locationScore * 0.15 +
        otherScore * 0.1) *
        10
    ) / 10;

  const reasons: string[] = [];
  if (matchingSkills.length > 0) {
    reasons.push(`Matches ${matchingSkills.length} key skills: ${matchingSkills.slice(0, 5).join(", ")}`);
  }
  if (missingSkills.length > 0) {
    reasons.push(`Missing skills to review: ${missingSkills.slice(0, 3).join(", ")}`);
  }
  reasons.push(locCompat);

  return {
    id: `match-${profile.id}-${job.id}`,
    candidate_id: profile.id,
    job_id: job.id,
    overall_score: overall,
    skills_score: Math.round(skillsScore * 10) / 10,
    experience_score: experienceScore,
    role_score: roleScore,
    education_score: educationScore,
    location_score: locationScore,
    other_score: otherScore,
    semantic_similarity: null,
    matching_skills: matchingSkills,
    missing_skills: missingSkills,
    experience_compatibility: expCompat,
    location_compatibility: locCompat,
    recommendation_reasons: reasons,
    disclaimer: "Match score indicates profile-to-listing relevance only, not hiring probability.",
    updated_at: nowIso(),
    job,
  };
}

export function prepareCareerPageApplication(
  job: JobListing,
  user: StoredUser,
  profile: CandidateProfile,
  resume: ResumeItem | null
): CareerPagePreparationResult {
  const urlLower = job.application_url.toLowerCase();
  const adapterName = urlLower.includes("greenhouse.io")
    ? "greenhouse_board"
    : urlLower.includes("lever.co")
      ? "lever_board"
      : urlLower.includes("ashbyhq.com")
        ? "ashby_board"
        : "playwright_generic";

  const nameParts = user.full_name.trim().split(/\s+/);
  const firstName = nameParts[0] || user.full_name;
  const lastName = nameParts.length > 1 ? nameParts.slice(1).join(" ") : "";

  const detectedFields: PreparedFormField[] = [
    { field_name: "first_name", field_type: "text", mapped_value: firstName, requires_manual_input: false },
    { field_name: "last_name", field_type: "text", mapped_value: lastName || null, requires_manual_input: !lastName },
    { field_name: "email", field_type: "email", mapped_value: user.email, requires_manual_input: false },
    { field_name: "phone", field_type: "tel", mapped_value: profile.phone, requires_manual_input: !profile.phone },
    { field_name: "resume", field_type: "file", mapped_value: resume ? resume.original_filename : null, requires_manual_input: !resume },
    { field_name: "linkedin_profile", field_type: "url", mapped_value: profile.linkedin_url, requires_manual_input: !profile.linkedin_url },
    { field_name: "work_authorization_declaration", field_type: "select", mapped_value: null, requires_manual_input: true },
  ];

  // Respect anti-bot / manual verification policy for external generic portals
  const requiresManualGate = adapterName === "playwright_generic";

  return {
    adapter_name: adapterName,
    application_url: job.application_url,
    status: requiresManualGate ? "manual_action_required" : "ready_for_review",
    requires_manual_action: requiresManualGate,
    manual_action_reason: requiresManualGate
      ? "External career portal may include CAPTCHA or legal attestation prompts. Review mapped details and complete submission directly on the official page."
      : null,
    detected_fields: detectedFields,
    resume_attached: Boolean(resume),
  };
}

export type EmailTone = "executive" | "technical" | "concise";

function extractJobFocusSentence(description: string): string {
  const sentences = description
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 25 && s.length <= 220);
  return (
    sentences[0] ||
    "delivering reliable, maintainable software systems with strong engineering standards"
  ).replace(/\.$/, "");
}

function buildCandidateSignature(user: StoredUser, profile: CandidateProfile): string[] {
  const lines = [user.full_name];
  if (profile.headline) lines.push(profile.headline);
  const contactParts = [user.email, profile.phone].filter(Boolean);
  if (contactParts.length > 0) lines.push(contactParts.join(" · "));
  const links = [profile.linkedin_url, profile.github_url, profile.portfolio_url].filter(Boolean);
  if (links.length > 0) lines.push(links.join(" | "));
  return lines;
}

export function generateCoverLetter(
  user: StoredUser,
  profile: CandidateProfile,
  job: JobListing,
  options?: { tone?: EmailTone; customFocus?: string | null }
): string {
  const tone = options?.tone || "executive";
  const customFocus = options?.customFocus?.trim();
  const candidateLower = new Set(profile.technical_skills.map((s) => s.toLowerCase()));
  const matchedReq = job.required_skills.filter((s) => candidateLower.has(s.toLowerCase()));
  const matchedPref = job.preferred_skills.filter((s) => candidateLower.has(s.toLowerCase()));
  const combinedMatched = Array.from(new Set([...matchedReq, ...matchedPref]));
  const highlightSkills =
    combinedMatched.length > 0
      ? combinedMatched
      : profile.technical_skills.length > 0
        ? profile.technical_skills.slice(0, 5)
        : job.required_skills.slice(0, 4);

  const expYears =
    profile.total_experience_years !== null
      ? `${profile.total_experience_years}+ years of hands-on experience`
      : "proven production experience";

  const recentRole = profile.experience?.[0] as { title?: string; company?: string } | undefined;
  const roleContext =
    recentRole?.title && recentRole?.company
      ? `Most recently as ${recentRole.title} at ${recentRole.company}, I have`
      : "Across my recent engineering work, I have";

  const jobFocus = extractJobFocusSentence(job.description);
  const locationFit =
    job.workplace_type === "remote"
      ? "I am well-suited for distributed remote collaboration across engineering and product teams."
      : job.location
        ? `I am also aligned with the ${job.location} (${job.workplace_type.replace("_", "-")}) arrangement.`
        : "";

  const paragraphs: string[] = [
    `Dear ${job.company_name} Hiring Team,`,
    "",
    `I am writing to apply for the ${job.title} position at ${job.company_name}${job.location ? ` (${job.location})` : ""}. With ${expYears} and direct experience across ${highlightSkills.slice(0, 5).join(", ") || "modern software engineering"}, I was drawn to your team's focus on ${jobFocus}.`,
    "",
    `${roleContext} ${profile.summary ? profile.summary.charAt(0).toLowerCase() + profile.summary.slice(1) : `focused on building resilient, maintainable systems using ${highlightSkills.slice(0, 4).join(", ")}.`}`,
  ];

  if (tone === "technical" && combinedMatched.length > 0) {
    paragraphs.push(
      "",
      `From a technical standpoint, my verified background directly covers ${combinedMatched.join(", ")}${profile.certifications?.length ? ` alongside credentials including ${profile.certifications.slice(0, 2).join(", ")}` : ""}.`
    );
  }

  if (customFocus) {
    paragraphs.push("", `In particular, I would highlight: ${customFocus}`);
  }

  paragraphs.push(
    "",
    `${locationFit ? `${locationFit} ` : ""}Thank you for your time and consideration—I would welcome the opportunity to discuss how I can contribute to ${job.company_name}.`,
    "",
    "Sincerely,",
    ...buildCandidateSignature(user, profile)
  );

  return paragraphs.join("\n");
}

export function generateApplicationEmail(
  user: StoredUser,
  profile: CandidateProfile,
  job: JobListing,
  options?: { tone?: EmailTone; customFocus?: string | null }
): { subject: string; body: string } {
  const tone = options?.tone || "executive";
  const customFocus = options?.customFocus?.trim();

  const candidateLower = new Set(profile.technical_skills.map((s) => s.toLowerCase()));
  const matchedRequired = job.required_skills.filter((s) => candidateLower.has(s.toLowerCase()));
  const matchedPreferred = job.preferred_skills.filter((s) => candidateLower.has(s.toLowerCase()));
  const allMatched = Array.from(new Set([...matchedRequired, ...matchedPreferred]));
  const additionalSkills = profile.technical_skills
    .filter((s) => !allMatched.some((m) => m.toLowerCase() === s.toLowerCase()))
    .slice(0, 3);

  const coreStackText =
    allMatched.length > 0
      ? allMatched.slice(0, 5).join(", ")
      : profile.technical_skills.slice(0, 5).join(", ") || job.required_skills.slice(0, 4).join(", ");

  const expText =
    profile.total_experience_years !== null
      ? `${profile.total_experience_years} years of experience`
      : "relevant industry experience";

  const recentRole = profile.experience?.[0] as { title?: string; company?: string } | undefined;
  const jobFocus = extractJobFocusSentence(job.description);
  const workplaceLabel = job.workplace_type.replace("_", "-");
  const signature = buildCandidateSignature(user, profile).join("\n");

  const subjectSuffix =
    allMatched.length >= 2
      ? ` (${allMatched.slice(0, 2).join(" / ")})`
      : profile.total_experience_years
        ? ` (${profile.total_experience_years}+ yrs exp)`
        : "";
  const subject = `Application: ${job.title}${subjectSuffix} — ${user.full_name}`;

  if (tone === "concise") {
    const lines = [
      `Hi ${job.company_name} Hiring Team,`,
      "",
      `I am applying for the ${job.title} role${job.location ? ` (${job.location})` : ""}. I bring ${expText} working with ${coreStackText}, directly aligned with your need around ${jobFocus}.`,
      customFocus ? `\nRelevant highlight: ${customFocus}` : "",
      "",
      `My resume and tailored cover letter are attached for review. I would appreciate the opportunity to speak with your team about this ${workplaceLabel} role.`,
      "",
      "Best regards,",
      signature,
    ].filter((l, idx, arr) => !(l === "" && arr[idx - 1] === ""));
    return { subject, body: lines.join("\n") };
  }

  if (tone === "technical") {
    const bullets: string[] = [
      `• Core Stack Alignment: Production experience in ${coreStackText}${additionalSkills.length ? ` (plus ${additionalSkills.join(", ")})` : ""}.`,
      recentRole?.title && recentRole?.company
        ? `• Recent Engineering Scope: ${recentRole.title} at ${recentRole.company} (${expText}).`
        : `• Experience Depth: ${expText}${profile.headline ? ` as a ${profile.headline}` : ""}.`,
      `• Role Focus Fit: Background directly supports ${jobFocus}.`,
    ];
    if (customFocus) {
      bullets.push(`• Key Highlight: ${customFocus}`);
    }
    const body = [
      `Hello ${job.company_name} Engineering & Recruiting Team,`,
      "",
      `I am reaching out regarding the ${job.title} opening${job.location ? ` in ${job.location}` : ""}. After reviewing the technical scope around ${jobFocus}, I believe my production background aligns strongly with your engineering goals:`,
      "",
      ...bullets,
      "",
      profile.summary
        ? `${profile.summary}`
        : `I prioritize clean architecture, automated verification, and reliable production delivery.`,
      "",
      `I have attached my resume and tailored cover letter and would welcome a technical conversation at your convenience.`,
      "",
      "Best regards,",
      signature,
    ].join("\n");
    return { subject, body };
  }

  // Default: "executive" (Balanced & Impact-Focused)
  const highlights: string[] = [
    `• Verified Alignment: ${expText} delivering production software with ${coreStackText}.`,
    recentRole?.title && recentRole?.company
      ? `• Relevant Track Record: ${recentRole.title} at ${recentRole.company}${profile.certifications?.length ? ` · ${profile.certifications[0]}` : ""}.`
      : `• Role Readiness: Ready for ${workplaceLabel} collaboration${job.location ? ` (${job.location})` : ""}.`,
  ];
  if (customFocus) {
    highlights.push(`• Specific Focus: ${customFocus}`);
  } else if (profile.preferred_roles?.length) {
    highlights.push(`• Target Direction: Focused on ${profile.preferred_roles.slice(0, 2).join(" / ")} impact.`);
  }

  const body = [
    `Dear ${job.company_name} Hiring Team,`,
    "",
    `I am excited to apply for the ${job.title} opportunity at ${job.company_name}${job.location ? ` (${job.location})` : ""}. Your team's focus on ${jobFocus} matches my background closely.`,
    "",
    ...highlights,
    "",
    profile.summary
      ? `${profile.summary}`
      : `I have attached my resume and tailored cover letter detailing my background across ${coreStackText}.`,
    "",
    `Thank you for your consideration—I look forward to the possibility of discussing how I can contribute to ${job.company_name}.`,
    "",
    "Best regards,",
    signature,
  ].join("\n");

  return { subject, body };
}

export function generateInterviewPrep(job: JobListing): InterviewPrepOutput {
  const topSkills = job.required_skills.slice(0, 3);
  const skillText = topSkills.length > 0 ? topSkills.join(", ") : "your core stack";
  return {
    technical_questions: [
      {
        question: `How would you architect a scalable service for ${job.company_name} using ${skillText}?`,
        focus_area: topSkills[0] || "System Design",
        suggested_structure: "Requirements -> Data model -> API boundaries -> Bottlenecks & scaling.",
      },
      {
        question: `Walk through a challenging production bug involving ${topSkills[1] || "database performance"} and how you diagnosed it.`,
        focus_area: topSkills[1] || "Debugging",
        suggested_structure: "Symptom -> Hypothesis & telemetry -> Root cause -> Prevention.",
      },
    ],
    role_specific_questions: [
      {
        question: `In the ${job.title} role, how do you balance rapid product iteration with automated test coverage?`,
        focus_area: "Engineering Execution",
        suggested_structure: "Risk assessment -> Testing pyramid -> CI gates.",
      },
    ],
    scenario_questions: [
      {
        question: `A key dependency slows down under peak load right before a major launch at ${job.company_name}. What are your first three actions?`,
        focus_area: "Incident Response",
        suggested_structure: "Mitigate user impact -> Isolate cause -> Communicate & follow up.",
      },
    ],
    hr_questions: [
      {
        question: `Why does ${job.company_name}'s ${job.title} opportunity align with your next career step?`,
        focus_area: "Motivation & Culture",
        suggested_structure: "Relevant past impact -> Alignment with mission -> Growth goals.",
      },
    ],
  };
}

export function evaluateInterviewAnswer(
  question: string,
  answer: string,
  jobTitle?: string | null
): InterviewFeedbackOutput {
  const cleaned = answer.trim();
  const rawTokens = cleaned.split(/\s+/).filter(Boolean);
  const wordCount = rawTokens.length;

  const stopWords = new Set([
    "how", "what", "why", "when", "where", "which", "who", "would", "could", "should",
    "you", "your", "for", "the", "and", "with", "using", "from", "into", "that", "this",
    "these", "those", "have", "has", "had", "are", "was", "were", "will", "can", "about",
    "role", "walk", "through", "major", "right", "before", "first", "three", "does",
  ]);

  const questionKeywords = Array.from(
    new Set(
      question
        .toLowerCase()
        .replace(/[^a-z0-9.+_-]+/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !stopWords.has(w))
    )
  );

  const domainKeywords = [
    "architect", "architecture", "scale", "scalable", "service", "microservices", "monolith",
    "cache", "caching", "redis", "database", "postgres", "postgresql", "sql", "nosql",
    "index", "indexing", "query", "queries", "api", "rest", "graphql", "grpc", "queue",
    "kafka", "async", "worker", "react", "next", "nextjs", "typescript", "javascript",
    "python", "fastapi", "node", "docker", "kubernetes", "aws", "gcp", "terraform",
    "cdn", "load", "balancer", "sharding", "partition", "replication", "replica",
    "latency", "throughput", "p95", "p99", "metric", "metrics", "benchmark", "benchmarks",
    "monitor", "monitoring", "observability", "telemetry", "logging", "tracing", "alert",
    "incident", "mitigate", "mitigation", "rollback", "failover", "circuit", "breaker",
    "rate", "limit", "test", "tests", "testing", "unit", "integration", "e2e", "ci", "cd",
    "deploy", "deployment", "security", "auth", "oauth", "validation", "trade-off",
    "tradeoff", "bottleneck", "consistency", "availability", "idempotent", "schema",
    "migration", "refactored", "optimized", "designed", "implemented", "delivered",
    "ownership", "stakeholder", "alignment", "impact", "outcome", "team", "user", "users",
  ];

  const answerLower = cleaned.toLowerCase();
  const alphaWords = rawTokens
    .map((t) => t.toLowerCase().replace(/[^a-z]/g, ""))
    .filter((w) => w.length >= 2);
  const hasVowels = alphaWords.filter((w) => /[aeiouy]/.test(w)).length;

  const questionHits = questionKeywords.filter((kw) => answerLower.includes(kw));
  const domainHits = domainKeywords.filter((kw) =>
    new RegExp(`(?:^|\\W)${kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:$|\\W)`, "i").test(
      answerLower
    )
  );
  const hasMetrics = /\d+%|\d+x|\d+\s*(ms|s|sec|users|requests|rps|qps|engineers|mb|gb)/i.test(
    cleaned
  );
  const hasReasoning =
    /\b(because|therefore|so that|in order to|trade-?off|compared to|instead of|first|second|then|finally|resulted in|reduced|improved|increased)\b/i.test(
      cleaned
    );
  const isUncertainOrWrong =
    /\b(i don'?t know|idk|no idea|not sure|skip|n\/a|none|nothing|asdf|qwerty|lorem ipsum)\b/i.test(
      answerLower
    );

  const roleLabel = jobTitle || "Role";
  const outline = `Context (${roleLabel}): State the problem and constraints in 1–2 sentences. Action: Detail the technical or behavioral decision you drove for "${question.slice(0, 65)}..." and why alternatives were rejected. Result: Close with measurable impact and lessons applied.`;

  // Guard 1: Gibberish, placeholder, or ultra-short non-answer (e.g. "abf", "test", "idk")
  const looksLikeGibberish =
    wordCount < 5 ||
    cleaned.length < 20 ||
    hasVowels === 0 ||
    (alphaWords.length > 0 && hasVowels / alphaWords.length < 0.5) ||
    /(.)\1{4,}/.test(answerLower) ||
    (isUncertainOrWrong && wordCount < 15);

  if (looksLikeGibberish) {
    const score = wordCount <= 1 || isUncertainOrWrong ? 1 : 1.5;
    return {
      score_out_of_10: score,
      strengths: [
        "No substantive strengths identified — the submission is too brief or incomplete to evaluate.",
      ],
      improvements: [
        `Your response (${wordCount} word${wordCount === 1 ? "" : "s"}) does not answer the question or demonstrate relevant reasoning.`,
        questionKeywords.length > 0
          ? `Address key prompt concepts directly (such as ${questionKeywords.slice(0, 4).join(", ")}).`
          : "Explain your concrete approach, trade-offs considered, and measurable outcomes.",
      ],
      improved_sample_outline: outline,
    };
  }

  // Guard 2: Longer text that is completely off-topic / wrong (zero prompt & domain alignment)
  const relevanceScore = questionHits.length * 1.1 + domainHits.length * 0.55;
  if (questionHits.length === 0 && domainHits.length === 0) {
    const score = isUncertainOrWrong ? 1.5 : Math.min(2.5, Math.round((1.5 + Math.min(1, wordCount / 40)) * 10) / 10);
    return {
      score_out_of_10: score,
      strengths: [
        "Formatted as a multi-word response, though it lacks technical or role-specific alignment with the prompt.",
      ],
      improvements: [
        `The answer appears off-topic or inaccurate for "${question.slice(0, 75)}${question.length > 75 ? "..." : ""}".`,
        questionKeywords.length > 0
          ? `Incorporate concrete details around ${questionKeywords.slice(0, 5).join(", ")}, system trade-offs, and results.`
          : "Connect your answer directly to the prompt using Situation, Action, and measurable Result.",
      ],
      improved_sample_outline: outline,
    };
  }

  // Substantive evaluation for genuine attempts
  const depthPoints = Math.min(2.6, wordCount / 14);
  const relevancePoints = Math.min(2.8, relevanceScore);
  const reasoningPoints = hasReasoning ? 0.8 : 0;
  const metricsPoints = hasMetrics ? 1.0 : 0;
  const rawScore = 2.4 + depthPoints + relevancePoints + reasoningPoints + metricsPoints;
  const score = Math.min(9.5, Math.max(3, Math.round(rawScore * 10) / 10));

  const strengths: string[] = [];
  if (questionHits.length > 0) {
    strengths.push(
      `Addresses prompt concepts directly (${questionHits.slice(0, 4).join(", ")}).`
    );
  } else {
    strengths.push(
      `Applies relevant engineering practices (${domainHits.slice(0, 4).join(", ")}).`
    );
  }
  if (hasReasoning) {
    strengths.push("Explains cause-and-effect reasoning or architectural trade-offs.");
  }
  if (hasMetrics) {
    strengths.push("Includes concrete metrics or quantifiable impact.");
  }
  if (wordCount >= 35) {
    strengths.push("Provides strong explanation depth and context.");
  }

  const improvements: string[] = [];
  if (!hasMetrics) {
    improvements.push(
      "Add quantifiable impact (e.g., latency reduction %, throughput gain, or error-rate drop)."
    );
  }
  if (!hasReasoning) {
    improvements.push(
      "Explicitly explain why you chose this approach over alternatives (trade-offs & failure modes)."
    );
  }
  if (wordCount < 35) {
    improvements.push(
      "Expand slightly using the STAR or Requirements -> Design -> Scaling structure for full depth."
    );
  }
  if (questionHits.length === 0 && questionKeywords.length > 0) {
    improvements.push(
      `Tie your explanation explicitly back to ${questionKeywords.slice(0, 3).join(", ")}.`
    );
  }
  if (improvements.length === 0) {
    improvements.push(
      "Close with one crisp sentence summarizing long-term operational lessons or scalability limits."
    );
  }

  return {
    score_out_of_10: score,
    strengths,
    improvements,
    improved_sample_outline: outline,
  };
}

function stripHtmlTags(raw: string | undefined | null): string {
  if (!raw) return "";
  return raw
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/\s+/g, " ")
    .trim();
}

function inferSkillsFromText(text: string): string[] {
  const lower = text.toLowerCase();
  const matched = KNOWN_TECH_SKILLS.filter((skill) => {
    const escaped = skill.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?:^|\\W)${escaped}(?:$|\\W)`, "i").test(lower);
  });
  if (/\bmern\b/i.test(lower)) {
    for (const part of ["MongoDB", "Express.js", "React", "Node.js"]) {
      if (!matched.includes(part)) matched.push(part);
    }
  }
  return matched.length > 0 ? matched.slice(0, 12) : ["Software Engineering"];
}

function isSafePublicHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host === "::1" ||
      host.endsWith(".local") ||
      /^10\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

type SyncJobCandidate = {
  source_job_id: string;
  title: string;
  description: string;
  location: string;
  country: string;
  city: string | null;
  workplace_type: string;
  employment_type: string;
  required_skills: string[];
  original_job_url: string;
  application_url: string;
  published_at: string;
};

async function fetchLiveBoardJobs(board: CompanyBoardItem): Promise<SyncJobCandidate[]> {
  const slug = encodeURIComponent(board.ats_identifier.trim());
  const provider = board.ats_provider.toLowerCase();
  const fallbackCountry = board.country || "Worldwide Remote";

  if (provider === "greenhouse") {
    const res = await fetch(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`, {
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) throw new Error(`Greenhouse API returned ${res.status}`);
    const payload = (await res.json()) as { jobs?: Array<Record<string, unknown>> };
    return (payload.jobs || []).slice(0, 50).map((raw) => {
      const title = String(raw.title || "Open Role").trim();
      const loc = String((raw.location as { name?: string } | undefined)?.name || fallbackCountry);
      const desc = stripHtmlTags(String(raw.content || "")) || `${title} at ${board.company_name}`;
      const absUrl = String(raw.absolute_url || board.career_page_url || "");
      return {
        source_job_id: String(raw.id),
        title,
        description: desc.slice(0, 2400),
        location: loc,
        country: loc.toLowerCase().includes("remote") ? "Worldwide Remote" : fallbackCountry,
        city: loc.split(",")[0]?.trim() || null,
        workplace_type: /remote/i.test(`${loc} ${title}`)
          ? "remote"
          : /hybrid/i.test(`${loc} ${title}`)
            ? "hybrid"
            : "on_site",
        employment_type: "full_time",
        required_skills: inferSkillsFromText(desc),
        original_job_url: absUrl,
        application_url: absUrl,
        published_at: String(raw.first_published || raw.updated_at || nowIso()),
      };
    });
  }

  if (provider === "lever") {
    const res = await fetch(`https://api.lever.co/v0/postings/${slug}?mode=json`, {
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) throw new Error(`Lever API returned ${res.status}`);
    const payload = (await res.json()) as Array<Record<string, unknown>>;
    return (Array.isArray(payload) ? payload : []).slice(0, 50).map((raw) => {
      const title = String(raw.text || "Open Role").trim();
      const cats = (raw.categories as { location?: string; commitment?: string } | undefined) || {};
      const loc = String(cats.location || fallbackCountry);
      const desc =
        stripHtmlTags(String(raw.descriptionPlain || raw.description || "")) ||
        `${title} at ${board.company_name}`;
      const hosted = String(raw.hostedUrl || "");
      return {
        source_job_id: String(raw.id),
        title,
        description: desc.slice(0, 2400),
        location: loc,
        country: loc.toLowerCase().includes("remote") ? "Worldwide Remote" : fallbackCountry,
        city: loc.split(",")[0]?.trim() || null,
        workplace_type: /remote/i.test(`${loc} ${title} ${String(raw.workplaceType || "")}`)
          ? "remote"
          : /hybrid/i.test(`${loc} ${title}`)
            ? "hybrid"
            : "on_site",
        employment_type: "full_time",
        required_skills: inferSkillsFromText(desc),
        original_job_url: hosted,
        application_url: String(raw.applyUrl || hosted),
        published_at: raw.createdAt ? new Date(Number(raw.createdAt)).toISOString() : nowIso(),
      };
    });
  }

  if (provider === "ashby") {
    const res = await fetch(`https://api.ashbyhq.com/posting-api/job-board/${slug}`, {
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) throw new Error(`Ashby API returned ${res.status}`);
    const payload = (await res.json()) as { jobs?: Array<Record<string, unknown>> };
    return (payload.jobs || []).slice(0, 50).map((raw) => {
      const title = String(raw.title || "Open Role").trim();
      const loc = String(raw.location || fallbackCountry);
      const desc =
        stripHtmlTags(String(raw.descriptionPlain || raw.descriptionHtml || "")) ||
        `${title} at ${board.company_name}`;
      const jobUrl = String(raw.jobUrl || "");
      return {
        source_job_id: String(raw.id),
        title,
        description: desc.slice(0, 2400),
        location: loc,
        country: raw.isRemote || /remote/i.test(loc) ? "Worldwide Remote" : fallbackCountry,
        city: loc.split(",")[0]?.trim() || null,
        workplace_type: raw.isRemote || /remote/i.test(loc) ? "remote" : "hybrid",
        employment_type: "full_time",
        required_skills: inferSkillsFromText(desc),
        original_job_url: jobUrl,
        application_url: String(raw.applyUrl || jobUrl),
        published_at: String(raw.publishedAt || nowIso()),
      };
    });
  }

  if (provider === "career_page") {
    const targetUrl = (board.career_page_url || board.ats_identifier).trim();
    if (!isSafePublicHttpUrl(targetUrl)) {
      throw new Error("Career page URL must be a valid public http(s) URL.");
    }
    const res = await fetch(targetUrl, {
      signal: AbortSignal.timeout(6000),
      headers: { "User-Agent": "GlobalHireAI-Bot/1.0" },
    });
    if (!res.ok) throw new Error(`Career page returned ${res.status}`);
    const htmlBody = await res.text();
    const scripts = Array.from(
      htmlBody.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)
    );
    const postings: Array<Record<string, unknown>> = [];
    const collectPostings = (node: unknown) => {
      if (Array.isArray(node)) {
        node.forEach(collectPostings);
      } else if (node && typeof node === "object") {
        const rec = node as Record<string, unknown>;
        const typ = rec["@type"];
        const types = Array.isArray(typ) ? typ : [typ];
        if (types.some((t) => typeof t === "string" && t.toLowerCase() === "jobposting")) {
          postings.push(rec);
        }
        if (rec["@graph"]) collectPostings(rec["@graph"]);
      }
    };
    for (const match of scripts) {
      try {
        collectPostings(JSON.parse(match[1].trim()));
      } catch {
        // ignore invalid JSON-LD blocks
      }
    }
    return postings.slice(0, 50).map((raw, idx) => {
      const title = String(raw.title || `Role #${idx + 1}`).trim();
      const desc = stripHtmlTags(String(raw.description || "")) || title;
      const jobUrl = String(raw.url || targetUrl);
      const idVal =
        raw.identifier && typeof raw.identifier === "object"
          ? (raw.identifier as { value?: string }).value
          : raw.identifier;
      return {
        source_job_id: String(
          idVal || crypto.createHash("sha256").update(`${board.company_name}|${title}|${jobUrl}`).digest("hex").slice(0, 16)
        ),
        title,
        description: desc.slice(0, 2400),
        location: fallbackCountry,
        country: fallbackCountry,
        city: null,
        workplace_type: String(raw.jobLocationType || "").toUpperCase() === "TELECOMMUTE" ? "remote" : "hybrid",
        employment_type: "full_time",
        required_skills: inferSkillsFromText(desc),
        original_job_url: jobUrl,
        application_url: jobUrl,
        published_at: String(raw.datePosted || nowIso()),
      };
    });
  }

  return [];
}

export async function syncCompanyBoardInStore(
  board: CompanyBoardItem,
  actor: StoredUser
): Promise<SyncResultItem> {
  const store = getStore();
  if (board.integration_status !== "active") {
    return {
      board_id: board.id,
      fetched_count: 0,
      created_count: 0,
      updated_count: 0,
      deduplicated_count: 0,
      errors: ["Company job board integration is disabled."],
    };
  }

  const demoFallbackSlugs = new Set(["northstarcloud", "vectorforge", "finbridge", "acmecorp"]);
  let candidates: SyncJobCandidate[] = [];
  const errors: string[] = [];

  try {
    candidates = await fetchLiveBoardJobs(board);
  } catch (err) {
    if (!demoFallbackSlugs.has(board.ats_identifier.toLowerCase())) {
      const msg = err instanceof Error ? err.message : "Failed to fetch live company board.";
      board.last_error = msg;
      errors.push(msg);
      return {
        board_id: board.id,
        fetched_count: 0,
        created_count: 0,
        updated_count: 0,
        deduplicated_count: 0,
        errors,
      };
    }
  }

  if (candidates.length === 0 && demoFallbackSlugs.has(board.ats_identifier.toLowerCase())) {
    candidates = [
      {
        source_job_id: `${board.ats_provider}-${board.ats_identifier}-sync-1`,
        title: `Software Engineer — ${board.company_name}`,
        description: `Join ${board.company_name} via ${board.ats_provider} board (${board.ats_identifier}) to build high-impact cloud products.`,
        location: board.country || "Remote",
        country: board.country || "Worldwide Remote",
        city: null,
        workplace_type: board.country === "Worldwide Remote" ? "remote" : "hybrid",
        employment_type: "full_time",
        required_skills: ["TypeScript", "Python", "PostgreSQL", "Docker"],
        original_job_url: board.career_page_url || `https://example.com/${board.ats_identifier}`,
        application_url: board.career_page_url || `https://example.com/${board.ats_identifier}/apply`,
        published_at: nowIso(),
      },
    ];
  }

  let created = 0;
  let updated = 0;
  let deduplicated = 0;

  for (const item of candidates) {
    const existingIdx = store.jobs.findIndex(
      (j) =>
        j.source_name === board.ats_provider &&
        j.source_job_id === item.source_job_id
    );
    if (existingIdx >= 0) {
      store.jobs[existingIdx] = {
        ...store.jobs[existingIdx],
        title: item.title,
        description: item.description,
        location: item.location,
        country: item.country,
        city: item.city,
        workplace_type: item.workplace_type,
        required_skills: item.required_skills,
        status: "active",
        published_at: item.published_at || nowIso(),
      };
      updated += 1;
    } else if (
      store.jobs.some(
        (j) =>
          j.company_name.toLowerCase() === board.company_name.toLowerCase() &&
          j.title.toLowerCase() === item.title.toLowerCase() &&
          (j.location || "").toLowerCase() === (item.location || "").toLowerCase()
      )
    ) {
      deduplicated += 1;
    } else {
      store.jobs.unshift({
        id: `job-${crypto.randomUUID()}`,
        company_id: board.id,
        title: item.title,
        company_name: board.company_name,
        description: item.description,
        location: item.location,
        country: item.country,
        city: item.city,
        salary_min: null,
        salary_max: null,
        salary_currency: null,
        employment_type: item.employment_type,
        workplace_type: item.workplace_type,
        required_skills: item.required_skills,
        preferred_skills: [],
        experience_min_years: null,
        experience_max_years: null,
        education_requirements: null,
        visa_sponsorship: null,
        source_name: board.ats_provider,
        source_job_id: item.source_job_id,
        original_job_url: item.original_job_url,
        application_url: item.application_url,
        published_at: item.published_at || nowIso(),
        status: "active",
        created_at: nowIso(),
      });
      created += 1;
    }
  }

  board.last_successful_collection_at = nowIso();
  board.last_error = null;
  recordAudit(actor, "admin.board_sync", "company_board", board.id, {
    company_name: board.company_name,
    fetched: candidates.length,
    created,
    updated,
    deduplicated,
  });

  return {
    board_id: board.id,
    fetched_count: candidates.length,
    created_count: created,
    updated_count: updated,
    deduplicated_count: deduplicated,
    errors,
  };
}

function inferCountryFromText(location: string | null | undefined, fallback = "Worldwide Remote"): string {
  const low = (location || "").toLowerCase();
  if (!low) return fallback;
  if (/\b(india|bengaluru|bangalore|hyderabad|mumbai|pune|delhi|noida|gurgaon|gurugram|chennai|kolkata)\b/.test(low)) {
    return "India";
  }
  if (/\b(united states|usa|u\.s\.|san francisco|new york|seattle|austin|boston|chicago|california)\b/.test(low)) {
    return "United States";
  }
  if (/\b(united kingdom|uk|london|manchester)\b/.test(low)) return "United Kingdom";
  if (/\b(canada|toronto|vancouver|montreal)\b/.test(low)) return "Canada";
  if (/\b(germany|berlin|munich|hamburg|frankfurt)\b/.test(low)) return "Germany";
  if (/\b(netherlands|amsterdam|rotterdam)\b/.test(low)) return "Netherlands";
  if (/\b(australia|sydney|melbourne)\b/.test(low)) return "Australia";
  if (/\b(singapore)\b/.test(low)) return "Singapore";
  if (/\b(uae|dubai|abu dhabi)\b/.test(low)) return "UAE";
  if (/\b(worldwide|anywhere|global|remote)\b/.test(low)) return "Worldwide Remote";
  return fallback;
}

export function importJobIntoStore(
  actor: StoredUser,
  payload: {
    title: string;
    company_name: string;
    description: string;
    application_url: string;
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
  }
): JobListing {
  const store = getStore();
  const title = payload.title.trim();
  const companyName = payload.company_name.trim();
  const description = payload.description.trim();
  const origUrl = (payload.original_job_url || payload.application_url).trim();
  const applyUrl = payload.application_url.trim();
  const sourceName = (payload.source_name || "chrome_clipper").trim().toLowerCase();
  const sourceJobId =
    payload.source_job_id?.trim() ||
    crypto
      .createHash("sha256")
      .update(`${sourceName}|${origUrl}|${title}|${companyName}`)
      .digest("hex")
      .slice(0, 24);

  const loc = payload.location?.trim() || payload.country?.trim() || "Remote";
  const inferredCountry = payload.country?.trim() || inferCountryFromText(loc, "Worldwide Remote");
  const city = payload.city?.trim() || (loc.includes(",") ? loc.split(",")[0].trim() : null);
  const workplaceType =
    payload.workplace_type && ["remote", "hybrid", "on_site"].includes(payload.workplace_type)
      ? payload.workplace_type
      : /remote/i.test(`${loc} ${title}`)
        ? "remote"
        : /hybrid/i.test(`${loc} ${title}`)
          ? "hybrid"
          : "on_site";
  const skills =
    payload.required_skills && payload.required_skills.length > 0
      ? payload.required_skills
      : inferSkillsFromText(`${title} ${description}`);

  const existing = store.jobs.find(
    (j) =>
      (j.source_name === sourceName && j.source_job_id === sourceJobId) ||
      j.original_job_url === origUrl ||
      (j.company_name.toLowerCase() === companyName.toLowerCase() &&
        j.title.toLowerCase() === title.toLowerCase() &&
        (j.location || "").toLowerCase() === loc.toLowerCase())
  );

  if (existing) {
    existing.title = title;
    existing.description = description.slice(0, 6000);
    existing.location = loc;
    existing.country = inferredCountry;
    existing.city = city;
    existing.workplace_type = workplaceType;
    existing.application_url = applyUrl;
    existing.salary_min = payload.salary_min ?? existing.salary_min;
    existing.salary_max = payload.salary_max ?? existing.salary_max;
    existing.salary_currency =
      payload.salary_currency ?? existing.salary_currency ?? (inferredCountry === "India" ? "INR" : null);
    existing.required_skills = skills;
    existing.status = "active";
    existing.published_at = nowIso();
    saveStoreSnapshot(store);
    return existing;
  }

  const created: JobListing = {
    id: `job-${crypto.randomUUID()}`,
    company_id: null,
    title,
    company_name: companyName,
    description: description.slice(0, 6000),
    location: loc,
    country: inferredCountry,
    city,
    salary_min: payload.salary_min ?? null,
    salary_max: payload.salary_max ?? null,
    salary_currency: payload.salary_currency ?? (inferredCountry === "India" ? "INR" : null),
    employment_type: payload.employment_type || "full_time",
    workplace_type: workplaceType,
    required_skills: skills,
    preferred_skills: [],
    experience_min_years: null,
    experience_max_years: null,
    education_requirements: null,
    visa_sponsorship: null,
    source_name: sourceName,
    source_job_id: sourceJobId,
    original_job_url: origUrl,
    application_url: applyUrl,
    published_at: nowIso(),
    status: "active",
    created_at: nowIso(),
  };

  store.jobs.unshift(created);
  recordAudit(actor, "job.imported", "job", created.id, {
    source_name: sourceName,
    title,
    company_name: companyName,
  });
  return created;
}

export async function syncMarketFeedsInStore(
  actor: StoredUser,
  adzunaCountry = "in"
): Promise<SyncResultItem[]> {
  const store = getStore();
  const results: SyncResultItem[] = [];

  type FeedSpec = {
    source: string;
    run: () => Promise<
      Array<{
        source_job_id: string;
        title: string;
        company_name: string;
        description: string;
        location: string;
        country: string;
        workplace_type: string;
        employment_type: string;
        required_skills: string[];
        salary_min?: number | null;
        salary_max?: number | null;
        salary_currency?: string | null;
        url: string;
        published_at: string;
      }>
    >;
  };

  const feeds: FeedSpec[] = [
    {
      source: "remotive",
      run: async () => {
        const res = await fetch("https://remotive.com/api/remote-jobs?category=software-dev&limit=30", {
          signal: AbortSignal.timeout(7000),
        });
        if (!res.ok) throw new Error(`Remotive API returned ${res.status}`);
        const json = (await res.json()) as { jobs?: Array<Record<string, unknown>> };
        return (json.jobs || []).slice(0, 30).map((j) => {
          const desc = stripHtmlTags(String(j.description || "")) || String(j.title || "");
          const loc = String(j.candidate_required_location || "Worldwide Remote");
          return {
            source_job_id: String(j.id),
            title: String(j.title || "Remote Engineer"),
            company_name: String(j.company_name || "Remote Employer"),
            description: desc.slice(0, 2400),
            location: loc,
            country: inferCountryFromText(loc, "Worldwide Remote"),
            workplace_type: "remote",
            employment_type: /contract/i.test(String(j.job_type || "")) ? "contract" : "full_time",
            required_skills: inferSkillsFromText(desc),
            url: String(j.url || ""),
            published_at: String(j.publication_date || nowIso()),
          };
        });
      },
    },
    {
      source: "arbeitnow",
      run: async () => {
        const res = await fetch("https://www.arbeitnow.com/api/job-board-api", {
          signal: AbortSignal.timeout(7000),
        });
        if (!res.ok) throw new Error(`Arbeitnow API returned ${res.status}`);
        const json = (await res.json()) as { data?: Array<Record<string, unknown>> };
        return (json.data || []).slice(0, 30).map((j) => {
          const desc = stripHtmlTags(String(j.description || "")) || String(j.title || "");
          const loc = String(j.location || "Europe");
          const isRemote = Boolean(j.remote);
          return {
            source_job_id: String(j.slug || j.url),
            title: String(j.title || "Engineer"),
            company_name: String(j.company_name || "Employer"),
            description: desc.slice(0, 2400),
            location: loc,
            country: inferCountryFromText(loc, isRemote ? "Worldwide Remote" : "Germany"),
            workplace_type: isRemote ? "remote" : /hybrid/i.test(loc) ? "hybrid" : "on_site",
            employment_type: "full_time",
            required_skills: inferSkillsFromText(desc),
            url: String(j.url || ""),
            published_at: j.created_at
              ? new Date(Number(j.created_at) * 1000).toISOString()
              : nowIso(),
          };
        });
      },
    },
    {
      source: "himalayas",
      run: async () => {
        const res = await fetch("https://himalayas.app/jobs/api?limit=25", {
          signal: AbortSignal.timeout(7000),
        });
        if (!res.ok) throw new Error(`Himalayas API returned ${res.status}`);
        const json = (await res.json()) as { jobs?: Array<Record<string, unknown>> };
        return (json.jobs || []).slice(0, 25).map((j) => {
          const desc =
            stripHtmlTags(String(j.description || j.excerpt || "")) || String(j.title || "");
          const locs = Array.isArray(j.locationRestrictions)
            ? (j.locationRestrictions as string[])
            : [];
          const loc = locs.length > 0 ? locs.slice(0, 3).join(", ") : "Worldwide Remote";
          return {
            source_job_id: String(j.guid || j.applicationLink),
            title: String(j.title || "Remote Role"),
            company_name: String(j.companyName || "Remote Company"),
            description: desc.slice(0, 2400),
            location: loc,
            country: inferCountryFromText(loc, "Worldwide Remote"),
            workplace_type: "remote",
            employment_type: "full_time",
            required_skills: inferSkillsFromText(desc),
            salary_min: typeof j.minSalary === "number" ? j.minSalary : null,
            salary_max: typeof j.maxSalary === "number" ? j.maxSalary : null,
            salary_currency: typeof j.currency === "string" ? j.currency : null,
            url: String(j.applicationLink || j.guid || ""),
            published_at: j.pubDate ? new Date(Number(j.pubDate) * 1000).toISOString() : nowIso(),
          };
        });
      },
    },
  ];

  const adzId = process.env.ADZUNA_APP_ID?.trim();
  const adzKey = process.env.ADZUNA_APP_KEY?.trim();
  if (adzId && adzKey) {
    const code = adzunaCountry.toLowerCase() === "uk" ? "gb" : adzunaCountry.toLowerCase();
    const countryMap: Record<string, [string, string]> = {
      in: ["India", "INR"],
      us: ["United States", "USD"],
      gb: ["United Kingdom", "GBP"],
      ca: ["Canada", "CAD"],
      de: ["Germany", "EUR"],
      nl: ["Netherlands", "EUR"],
      au: ["Australia", "AUD"],
      sg: ["Singapore", "SGD"],
    };
    const [defaultCountry, defaultCurrency] = countryMap[code] || ["India", "INR"];
    const targetCode = countryMap[code] ? code : "in";
    feeds.push({
      source: "adzuna",
      run: async () => {
        const res = await fetch(
          `https://api.adzuna.com/v1/api/jobs/${targetCode}/search/1?app_id=${encodeURIComponent(adzId)}&app_key=${encodeURIComponent(adzKey)}&results_per_page=25&what=${encodeURIComponent("software engineer developer")}&content-type=application/json`,
          { signal: AbortSignal.timeout(7000) }
        );
        if (!res.ok) throw new Error(`Adzuna API returned ${res.status}`);
        const json = (await res.json()) as { results?: Array<Record<string, unknown>> };
        return (json.results || []).slice(0, 25).map((j) => {
          const desc = stripHtmlTags(String(j.description || "")) || String(j.title || "");
          const title = stripHtmlTags(String(j.title || "Software Engineer"));
          const comp = (j.company as { display_name?: string } | undefined)?.display_name || "Employer";
          const loc =
            (j.location as { display_name?: string } | undefined)?.display_name || defaultCountry;
          return {
            source_job_id: String(j.id || j.redirect_url),
            title,
            company_name: comp,
            description: desc.slice(0, 2400),
            location: loc,
            country: inferCountryFromText(loc, defaultCountry),
            workplace_type: /remote/i.test(`${loc} ${title}`)
              ? "remote"
              : /hybrid/i.test(`${loc} ${title}`)
                ? "hybrid"
                : "on_site",
            employment_type: j.contract_type === "contract" ? "contract" : "full_time",
            required_skills: inferSkillsFromText(desc),
            salary_min: typeof j.salary_min === "number" ? Math.round(j.salary_min) : null,
            salary_max: typeof j.salary_max === "number" ? Math.round(j.salary_max) : null,
            salary_currency: defaultCurrency,
            url: String(j.redirect_url || ""),
            published_at: String(j.created || nowIso()),
          };
        });
      },
    });
  }

  for (const feed of feeds) {
    let fetchedCount = 0;
    let created = 0;
    let updated = 0;
    let deduplicated = 0;
    const errors: string[] = [];

    try {
      const items = await feed.run();
      fetchedCount = items.length;
      for (const item of items) {
        if (!item.url) continue;
        const existingIdx = store.jobs.findIndex(
          (j) => j.source_name === feed.source && j.source_job_id === item.source_job_id
        );
        if (existingIdx >= 0) {
          store.jobs[existingIdx] = {
            ...store.jobs[existingIdx],
            title: item.title,
            description: item.description,
            location: item.location,
            country: item.country,
            required_skills: item.required_skills,
            status: "active",
            published_at: item.published_at || nowIso(),
          };
          updated += 1;
        } else if (
          store.jobs.some(
            (j) =>
              j.company_name.toLowerCase() === item.company_name.toLowerCase() &&
              j.title.toLowerCase() === item.title.toLowerCase() &&
              (j.location || "").toLowerCase() === item.location.toLowerCase()
          )
        ) {
          deduplicated += 1;
        } else {
          store.jobs.unshift({
            id: `job-${crypto.randomUUID()}`,
            company_id: null,
            title: item.title,
            company_name: item.company_name,
            description: item.description,
            location: item.location,
            country: item.country,
            city: item.location.includes(",") ? item.location.split(",")[0].trim() : null,
            salary_min: item.salary_min ?? null,
            salary_max: item.salary_max ?? null,
            salary_currency: item.salary_currency ?? null,
            employment_type: item.employment_type,
            workplace_type: item.workplace_type,
            required_skills: item.required_skills,
            preferred_skills: [],
            experience_min_years: null,
            experience_max_years: null,
            education_requirements: null,
            visa_sponsorship: null,
            source_name: feed.source,
            source_job_id: item.source_job_id,
            original_job_url: item.url,
            application_url: item.url,
            published_at: item.published_at || nowIso(),
            status: "active",
            created_at: nowIso(),
          });
          created += 1;
        }
      }
    } catch (err) {
      errors.push(err instanceof Error ? err.message : `Failed to sync ${feed.source}`);
    }

    results.push({
      source_id: feed.source,
      fetched_count: fetchedCount,
      created_count: created,
      updated_count: updated,
      deduplicated_count: deduplicated,
      errors,
    });
  }

  recordAudit(actor, "jobs.sync_market_feeds", "job_source", null, {
    feeds: results.map((r) => ({ source: r.source_id, created: r.created_count, fetched: r.fetched_count })),
  });
  return results;
}
