export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-bold text-slate-900">Privacy Policy</h1>
      <p className="mt-4 text-sm leading-relaxed text-slate-600">
        GlobalHire AI processes candidate resumes, skills, and preferences locally using Ollama by
        default. Private candidate data is never shared with third-party AI providers or external
        employers without explicit candidate authorization. Candidates may disconnect email
        integrations and request full personal data deletion at any time.
      </p>
    </div>
  );
}
