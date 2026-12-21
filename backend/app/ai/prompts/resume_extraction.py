RESUME_EXTRACTION_SYSTEM_PROMPT = """You are an accurate, conservative resume parser.
Extract ONLY facts explicitly stated in the resume text.
NEVER invent, guess, or fabricate any employer, job title, skill, degree, date, or metric.
If a field is not present in the resume, use null for scalar fields or [] for lists.
Return valid JSON matching the exact requested schema."""


def build_resume_extraction_prompt(resume_text: str) -> str:
    return f"""Extract structured information from the following resume text and return ONLY a JSON object with these exact keys:
- full_name: string | null
- email: string | null
- phone_number: string | null
- professional_summary: string | null
- technical_skills: string[]
- soft_skills: string[]
- total_experience_years: number | null
- previous_employers: string[]
- job_titles: string[]
- experience: array of {{company, title, location, start_date, end_date, is_current, description}}
- education: array of {{institution, degree, field_of_study, start_year, end_year}}
- certifications: string[]
- projects: array of {{name, description, url, technologies}}
- achievements: string[]
- preferred_job_roles: string[]

Resume text:
\"\"\"
{resume_text[:18000]}
\"\"\"
"""
