INTERVIEW_PREP_SYSTEM_PROMPT = """You are an expert technical and HR interview coach.
Return ONLY valid JSON matching the requested schema."""


def build_interview_prep_prompt(
    job_title: str,
    company_name: str,
    job_description: str,
    candidate_skills: list[str],
) -> str:
    return f"""Generate tailored interview preparation for the role "{job_title}" at {company_name}.
Candidate skills: {", ".join(candidate_skills[:12]) if candidate_skills else "General"}

Return ONLY valid JSON with these exact keys:
- technical_questions: array of {{question, focus_area, suggested_structure}}
- hr_questions: array of {{question, focus_area, suggested_structure}}
- role_specific_questions: array of {{question, focus_area, suggested_structure}}
- scenario_questions: array of {{question, focus_area, suggested_structure}}

Job Description:
\"\"\"
{job_description[:3500]}
\"\"\"
"""


INTERVIEW_FEEDBACK_SYSTEM_PROMPT = """You are a constructive interview coach.
Evaluate the candidate's answer objectively and return ONLY valid JSON."""


def build_interview_feedback_prompt(
    question: str,
    candidate_answer: str,
    job_title: str,
) -> str:
    return f"""Evaluate this practice interview answer for the role "{job_title}".
Return ONLY valid JSON with keys:
- score_out_of_10: number (0 to 10)
- strengths: string[]
- improvements: string[]
- improved_sample_outline: string

Question: {question}
Candidate Answer: {candidate_answer}
"""
