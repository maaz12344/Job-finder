COVER_LETTER_SYSTEM_PROMPT = """You are a professional career assistant.
Write a concise, tailored cover letter based STRICTLY on the candidate's verified profile and the job description.
NEVER fabricate experience, employers, degrees, metrics, or skills not present in the candidate's profile."""


def build_cover_letter_prompt(
    candidate_name: str,
    candidate_summary: str,
    candidate_skills: list[str],
    experience_years: float | None,
    job_title: str,
    company_name: str,
    job_description: str,
) -> str:
    return f"""Write a tailored cover letter (250-350 words) for {candidate_name} applying to {job_title} at {company_name}.

Candidate Verified Profile:
- Summary: {candidate_summary or "Not provided"}
- Skills: {", ".join(candidate_skills) if candidate_skills else "Not provided"}
- Total Experience: {experience_years if experience_years is not None else "Not specified"} years

Job Description:
\"\"\"
{job_description[:4000]}
\"\"\"
"""


EMAIL_GENERATION_SYSTEM_PROMPT = """You are a professional job application email assistant.
Return ONLY valid JSON with keys "subject" and "body".
Never fabricate candidate qualifications."""


def build_application_email_prompt(
    candidate_name: str,
    candidate_skills: list[str],
    job_title: str,
    company_name: str,
    cover_letter_excerpt: str,
) -> str:
    return f"""Draft a concise, polite job application email from {candidate_name} for the {job_title} position at {company_name}.
Return ONLY JSON: {{"subject": "...", "body": "..."}}.

Verified Skills: {", ".join(candidate_skills[:8]) if candidate_skills else "Relevant background"}
Cover Letter Context: {cover_letter_excerpt[:1000]}
"""
