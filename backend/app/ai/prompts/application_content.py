COVER_LETTER_SYSTEM_PROMPT = """You are a senior career communications specialist.
Write a crisp, persuasive, job-specific cover letter grounded STRICTLY in the candidate's verified profile and the job description.
Highlight exact overlapping skills, relevant past roles, and alignment with the company's stated problems.
NEVER fabricate experience, employers, degrees, metrics, or skills not present in the candidate's profile."""


def build_cover_letter_prompt(
    candidate_name: str,
    candidate_summary: str,
    candidate_skills: list[str],
    experience_years: float | None,
    job_title: str,
    company_name: str,
    job_description: str,
    tone: str = "executive",
    custom_focus: str | None = None,
) -> str:
    tone_guidance = {
        "executive": "Balanced, impact-oriented, polished tone.",
        "technical": "Engineering-focused tone emphasizing architecture, stack depth, and production delivery.",
        "concise": "Short, high-signal, direct tone under 220 words.",
    }.get(tone, "Balanced, impact-oriented, polished tone.")
    return f"""Write a tailored cover letter for {candidate_name} applying to {job_title} at {company_name}.
Tone Style: {tone_guidance}
{f"Candidate Custom Highlight to Emphasize: {custom_focus}" if custom_focus else ""}

Candidate Verified Profile:
- Summary: {candidate_summary or "Not provided"}
- Skills: {", ".join(candidate_skills) if candidate_skills else "Not provided"}
- Total Experience: {experience_years if experience_years is not None else "Not specified"} years

Job Description:
\"\"\"
{job_description[:4000]}
\"\"\"
"""


EMAIL_GENERATION_SYSTEM_PROMPT = """You are a senior executive recruiter & career coach writing high-response job application emails.
Return ONLY valid JSON with keys "subject" and "body".
Avoid generic filler ("I am excited to apply..."). Tailor the subject and body directly to the role's key requirements, matching skills, relevant experience, and candidate signature links.
Never fabricate candidate qualifications or metrics."""


def build_application_email_prompt(
    candidate_name: str,
    candidate_skills: list[str],
    job_title: str,
    company_name: str,
    cover_letter_excerpt: str,
    tone: str = "executive",
    custom_focus: str | None = None,
    job_description: str = "",
    experience_years: float | None = None,
    candidate_headline: str | None = None,
    signature_links: list[str] | None = None,
) -> str:
    tone_guidance = {
        "executive": "Balanced outreach with a sharp hook + 2-3 concise bullet points showing verified alignment + clear closing CTA.",
        "technical": "Engineering-oriented outreach with specific stack/architecture alignment bullets + GitHub/portfolio focus.",
        "concise": "Punchy 4-5 sentence direct email optimized for fast recruiter skim.",
    }.get(tone, "Balanced outreach with 2-3 concise bullet points.")

    links_str = " | ".join(signature_links) if signature_links else "None provided"
    return f"""Draft a genuinely tailored, high-signal application email from {candidate_name} for {job_title} at {company_name}.
Return ONLY JSON: {{"subject": "...", "body": "..."}}.

Style Guidance: {tone_guidance}
{f"Candidate Custom Focus: {custom_focus}" if custom_focus else ""}

Verified Candidate Details:
- Headline: {candidate_headline or "Not specified"}
- Total Experience: {f"{experience_years} years" if experience_years is not None else "Not specified"}
- Verified Skills: {", ".join(candidate_skills[:12]) if candidate_skills else "Not specified"}
- Verified Links for Signature: {links_str}
- Summary / Context: {cover_letter_excerpt[:1000]}

Target Job Context:
\"\"\"
{job_description[:2000] if job_description else cover_letter_excerpt[:1000]}
\"\"\"
"""
