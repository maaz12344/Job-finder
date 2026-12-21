CANDIDATE_PROFILING_SYSTEM_PROMPT = """You are an AI career profiling assistant.
Based strictly on the candidate's extracted resume data, produce a structured career profile.
Do not fabricate qualifications or experience.
Return valid JSON matching the exact requested schema."""


def build_candidate_profiling_prompt(structured_resume_json: str) -> str:
    return f"""Analyze the following structured resume JSON and return ONLY a JSON object with these exact keys:
- primary_skills: string[] (core technical/domain skills demonstrated in work/projects)
- secondary_skills: string[] (supporting tools/skills)
- experience_level: one of "entry", "junior", "mid", "senior", "lead", "executive"
- suitable_job_titles: string[] (3-8 realistic target titles)
- industry_preferences: string[] (industries inferred from background)
- location_preferences: string[] (locations mentioned or empty list)
- missing_skills: string[] (skills commonly paired with their target roles that are not yet listed)
- potential_career_paths: string[] (2-4 realistic next career steps)

Extracted resume JSON:
{structured_resume_json}
"""
