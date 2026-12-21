import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function FeaturesPage() {
  const features = [
    {
      title: "AI Resume Parsing (Ollama)",
      desc: "Extract structured skills, experience, education, and projects from PDF/DOCX resumes without sending private data to external paid APIs.",
    },
    {
      title: "Multi-Source Job Discovery",
      desc: "Modular connectors for Greenhouse, Lever, Ashby, and permitted company career pages with deduplication and normalization.",
    },
    {
      title: "Semantic Matching & Ranking",
      desc: "Hybrid scoring using pgvector embeddings, skill overlap, experience level, salary range, and visa/work authorization.",
    },
    {
      title: "Approval-First Automation",
      desc: "Generate tailored cover letters and application emails or prepare career-page forms with mandatory candidate approval before submission.",
    },
  ];

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8">
      <h1 className="text-3xl font-bold text-slate-900">Platform Capabilities</h1>
      <p className="mt-2 text-slate-600">
        Designed for transparent, privacy-preserving, global job discovery and application tracking.
      </p>
      <div className="mt-8 grid gap-6 md:grid-cols-2">
        {features.map((f) => (
          <Card key={f.title}>
            <CardHeader>
              <CardTitle>{f.title}</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-slate-600">{f.desc}</CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
