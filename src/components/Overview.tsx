import { Clock, Target, DollarSign, Layers, FileSearch, GitBranch, Scale } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

// Figures and wording mirror the AI Policy Foundry card on the portfolio site
// (mayukhg.github.io content/products.json). Keep the two in sync.
const outcomes = [
  {
    icon: Clock,
    value: "30 min",
    label: "Policy review cycle",
    note: "down from 1–3 weeks of manual drafting and review",
  },
  {
    icon: Target,
    value: "95%+",
    label: "Policy accuracy",
    note: "up from ~65% when generation isn't grounded in the organisation's own documents",
  },
  {
    icon: DollarSign,
    value: "$2.4M",
    label: "Annual savings",
    note: "from automating policy authoring and review",
  },
];

const story = [
  {
    icon: FileSearch,
    title: "The problem",
    body: "Cloud security policy is written by hand: 1–3 weeks per policy, 60–75% coverage. Providers ship new services faster than policy keeps up, so gaps (and risk) accumulate.",
  },
  {
    icon: Layers,
    title: "The approach",
    body: "A multi-agent system that generates, validates and continuously updates policy from live threat intel and the organisation's own uploaded risk and control documents.",
  },
  {
    icon: Scale,
    title: "Why AI is the right call",
    body: "Inputs are unstructured (threat feeds, regulations, risk registers) and the mapping is non-deterministic. Templates can't do that. Grounding in the organisation's own documents lifts accuracy from ~65% to ~95%.",
  },
  {
    icon: GitBranch,
    title: "The trade-off",
    body: "Multi-cloud breadth was deprioritised to first get per-clause traceability right. An auditor won't trust a policy they can't trace back to a specific control.",
  },
];

export const Overview = () => {
  return (
    <div className="space-y-12">
      <section className="space-y-4 text-center">
        <h2 className="text-3xl font-bold text-foreground">AI Policy Foundry</h2>
        <p className="mx-auto max-w-3xl text-lg text-muted-foreground">
          Autonomous cloud-security policy from live threat intel and your own risk register. Audit-ready in
          minutes, not weeks.
        </p>
      </section>

      <section className="grid gap-6 md:grid-cols-3">
        {outcomes.map((o) => (
          <Card key={o.label} className="enterprise-card">
            <CardContent className="space-y-2 p-6">
              <o.icon className="h-6 w-6 text-primary" />
              <div className="text-3xl font-bold text-foreground">{o.value}</div>
              <div className="font-semibold text-foreground">{o.label}</div>
              <p className="text-sm text-muted-foreground">{o.note}</p>
            </CardContent>
          </Card>
        ))}
      </section>

      <section className="grid gap-6 md:grid-cols-2">
        {story.map((s) => (
          <Card key={s.title} className="enterprise-card">
            <CardHeader>
              <CardTitle className="flex items-center gap-3 text-xl">
                <s.icon className="h-5 w-5 text-primary" />
                {s.title}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="leading-relaxed text-muted-foreground">{s.body}</p>
            </CardContent>
          </Card>
        ))}
      </section>

      <section className="text-center text-sm text-muted-foreground">
        Roadmap: threat correlation, batch document processing, OCR.
      </section>
    </div>
  );
};
