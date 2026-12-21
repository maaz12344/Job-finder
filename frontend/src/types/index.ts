export type UserRole = "candidate" | "recruiter" | "admin";

export interface User {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  is_verified: boolean;
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in: number;
  user: User;
}

export interface CandidateProfile {
  id: string;
  user_id: string;
  headline: string | null;
  summary: string | null;
  phone: string | null;
  current_country: string | null;
  current_city: string | null;
  total_experience_years: number | null;
  technical_skills: string[];
  soft_skills: string[];
  education: Record<string, unknown>[];
  experience: Record<string, unknown>[];
  certifications: string[];
  projects: Record<string, unknown>[];
  preferred_roles: string[];
  linkedin_url: string | null;
  github_url: string | null;
  portfolio_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface CandidatePreferences {
  id: string;
  candidate_id: string;
  preferred_countries: string[];
  preferred_cities: string[];
  workplace_types: string[];
  employment_types: string[];
  expected_salary_min: number | null;
  expected_salary_max: number | null;
  salary_currency: string;
  open_to_relocation: boolean;
  requires_visa_sponsorship: boolean;
  work_authorizations: string[];
  notice_period_days: number | null;
}

export interface SupportedCountry {
  id: string;
  code: string;
  name: string;
  default_currency: string;
  is_remote_region: boolean;
  is_active: boolean;
}

export interface ResumeExtraction {
  id: string;
  resume_id: string;
  model_used: string;
  status: string;
  structured_data: {
    full_name?: string | null;
    email?: string | null;
    phone_number?: string | null;
    professional_summary?: string | null;
    technical_skills?: string[];
    soft_skills?: string[];
    total_experience_years?: number | null;
    previous_employers?: string[];
    job_titles?: string[];
    experience?: Record<string, unknown>[];
    education?: Record<string, unknown>[];
    certifications?: string[];
    projects?: Record<string, unknown>[];
    achievements?: string[];
    preferred_job_roles?: string[];
  };
  ai_profile: {
    primary_skills?: string[];
    secondary_skills?: string[];
    experience_level?: string;
    suitable_job_titles?: string[];
    industry_preferences?: string[];
    location_preferences?: string[];
    missing_skills?: string[];
    potential_career_paths?: string[];
  };
  is_confirmed_by_candidate: boolean;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

export interface ResumeItem {
  id: string;
  candidate_id: string;
  original_filename: string;
  content_type: string;
  file_size_bytes: number;
  file_extension: string;
  extracted_text: string | null;
  extraction_method: string | null;
  is_primary: boolean;
  created_at: string;
  updated_at: string;
  extraction: ResumeExtraction | null;
}

export interface JobListing {
  id: string;
  company_id: string | null;
  title: string;
  company_name: string;
  description: string;
  location: string | null;
  country: string | null;
  city: string | null;
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string | null;
  employment_type: string;
  workplace_type: string;
  required_skills: string[];
  preferred_skills: string[];
  experience_min_years: number | null;
  experience_max_years: number | null;
  education_requirements: string | null;
  visa_sponsorship: boolean | null;
  source_name: string;
  source_job_id: string;
  original_job_url: string;
  application_url: string;
  published_at: string | null;
  status: string;
  created_at: string;
}

export interface JobListResponse {
  items: JobListing[];
  total: number;
  page: number;
  page_size: number;
}

export interface JobMatchItem {
  id: string;
  candidate_id: string;
  job_id: string;
  overall_score: number;
  skills_score: number;
  experience_score: number;
  role_score: number;
  education_score: number;
  location_score: number;
  other_score: number;
  semantic_similarity: number | null;
  matching_skills: string[];
  missing_skills: string[];
  experience_compatibility: string;
  location_compatibility: string;
  recommendation_reasons: string[];
  disclaimer: string;
  updated_at: string;
  job: JobListing;
}

export interface EmailConnectionItem {
  id: string;
  user_id: string;
  provider: string;
  email_address: string;
  scopes: string[];
  is_active: boolean;
  daily_sent_count: number;
  last_sent_at: string | null;
  created_at: string;
}

export interface ApplicationEventItem {
  id: string;
  event_type: string;
  from_status: string | null;
  to_status: string | null;
  created_at: string;
}

export interface PreparedFormField {
  field_name: string;
  field_type: string;
  mapped_value: string | null;
  requires_manual_input: boolean;
}

export interface CareerPagePreparationResult {
  adapter_name: string;
  application_url: string;
  status: "ready_for_review" | "manual_action_required";
  requires_manual_action: boolean;
  manual_action_reason: string | null;
  detected_fields: PreparedFormField[];
  resume_attached: boolean;
}

export interface ApplicationItem {
  id: string;
  candidate_id: string;
  job_id: string;
  resume_id: string | null;
  channel: string;
  status: string;
  application_url: string | null;
  email_recipient: string | null;
  email_subject: string | null;
  email_body: string | null;
  cover_letter_text: string | null;
  submission_confirmation: string | null;
  notes: string | null;
  follow_up_date?: string | null;
  career_page_prep?: CareerPagePreparationResult | null;
  applied_at: string | null;
  created_at: string;
  updated_at: string;
  job: JobListing;
  events: ApplicationEventItem[];
}

export interface CoverLetterResponse {
  job_id: string;
  cover_letter_text: string;
}

export interface GeneratedEmailOutput {
  subject: string;
  body: string;
}

export interface InterviewQuestionItem {
  question: string;
  focus_area: string;
  suggested_structure: string;
}

export interface InterviewPrepOutput {
  technical_questions: InterviewQuestionItem[];
  hr_questions: InterviewQuestionItem[];
  role_specific_questions: InterviewQuestionItem[];
  scenario_questions: InterviewQuestionItem[];
}

export interface InterviewFeedbackOutput {
  score_out_of_10: number;
  strengths: string[];
  improvements: string[];
  improved_sample_outline: string;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  category: string;
  title: string;
  message: string;
  link: string | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface NotificationPreference {
  id: string;
  user_id: string;
  in_app_enabled: boolean;
  email_enabled: boolean;
  frequency: "instant" | "daily" | "weekly";
  min_match_score: number;
}

export interface CompanyProfile {
  id: string;
  owner_user_id: string;
  name: string;
  website: string | null;
  career_page_url: string | null;
  country: string | null;
  industry: string | null;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface RecruiterApplicationItem {
  id: string;
  job_id: string;
  job_title: string;
  candidate_name: string;
  candidate_email: string;
  candidate_headline: string | null;
  candidate_skills: string[];
  candidate_experience_years: number | null;
  channel: string;
  status: string;
  cover_letter_text: string | null;
  applied_at: string | null;
  updated_at: string;
}

export interface JobSourceItem {
  id: string;
  name: string;
  source_type: string;
  base_url: string | null;
  is_active: boolean;
  rate_limit_per_minute: number;
  created_at: string;
}

export interface CompanyBoardItem {
  id: string;
  company_name: string;
  ats_provider: string;
  ats_identifier: string;
  career_page_url: string | null;
  country: string | null;
  integration_status: "active" | "disabled";
  last_successful_collection_at: string | null;
  last_error: string | null;
}

export interface SyncResultItem {
  board_id?: string | null;
  source_id?: string | null;
  fetched_count: number;
  created_count: number;
  updated_count: number;
  deduplicated_count: number;
  errors: string[];
}

export interface AuditLogItem {
  id: string;
  user_id: string | null;
  user_email: string | null;
  action: string;
  resource_type: string;
  resource_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface AdminOverview {
  total_users: number;
  active_jobs: number;
  total_applications: number;
  active_boards: number;
  active_countries: number;
}
