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


INTERVIEW_FEEDBACK_SYSTEM_PROMPT = """You are a strict, constructive technical and behavioral interview coach.
Evaluate the candidate's answer objectively against what the question actually asks.
Never invent strengths for gibberish, placeholder text, off-topic answers, or factually wrong claims.
Return ONLY valid JSON."""


def build_interview_feedback_prompt(
    question: str,
    candidate_answer: str,
    job_title: str,
) -> str:
    return f"""Evaluate this practice interview answer for the role "{job_title}".

Scoring Rubric (0 to 10):
- 0 to 2: Gibberish, placeholder text (e.g., "abf", "test", "idk"), under 10 words with no substance, completely off-topic, or factually wrong. Do NOT praise or fabricate strengths; state clearly why it fails.
- 3 to 4: Very vague, missing core requirements of the question, or flawed technical reasoning.
- 5 to 6: Partially answers the question but lacks depth, trade-offs, structure, or concrete examples.
- 7 to 8: Strong, accurate, well-structured answer with clear reasoning and relevant details.
- 9 to 10: Exceptional answer with deep technical/behavioral clarity, trade-offs, and measurable impact.

Return ONLY valid JSON with keys:
- score_out_of_10: number (0 to 10)
- strengths: string[] (honest strengths; if score <= 2, state that no substantive strengths were demonstrated)
- improvements: string[] (specific, actionable gaps based on the candidate's actual response)
- improved_sample_outline: string

Question: {question}
Candidate Answer: {candidate_answer}
"""
