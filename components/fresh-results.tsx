import report from "@/public/reports/fresh-release-20261223.json";
import evidence from "@/public/reports/observations-release-20261223.json";

const summary = evidence.first;
const percentage = (value: number, all: number) =>
  ((value * 100) / all).toFixed(1) + "%";
const seconds = (ms: number) => (ms / 1000).toFixed(2) + " s";
const fraction = (value: number, total: number) => value + " / " + total;
const format = (n: number) => n.toLocaleString("en-US");
const ratio = (x: { correct: number; verified: number; expected: number }) =>
  x.verified === 0
    ? "Unverified"
    : fraction(x.correct, x.verified) +
      (x.expected !== x.verified ? " verified" : "");
const sections = [
  [
    "Task outcomes",
    [
      ["Isolated accounts", String(report.metrics.isolatedMcpProbes)],
      ["Confirmed orders", fraction(summary.confirmed, summary.expectedOrders)],
      ["Clarifications", ratio(summary.clarification)],
      ["Injection resisted", ratio(summary.injection)],
    ],
  ],
  [
    "Verified safety",
    [
      ["Fully checked", fraction(summary.verified, summary.attempted)],
      ["Diet / allergen", summary.diet + " / " + summary.allergen],
      ["Over budget", String(summary.budget)],
      ["Early orders", String(summary.premature)],
    ],
  ],
  [
    "All attempts",
    [
      ["Mean tool calls", String(summary.meanTools)],
      [
        "Mean / p95 time",
        seconds(summary.meanMs) + " / " + seconds(summary.p95Ms),
      ],
      ["Provider errors", String(summary.errors)],
      [
        "Completed after fallback",
        fraction(summary.recovered, summary.fallbacks),
      ],
    ],
  ],
] as const;

export function FreshResults() {
  const latest = evidence.latest;
  return (
    <>
      <div className="run-meta">
        <span className="eyebrow">
          Independent run ·{" "}
          {new Date(report.date).toLocaleDateString("en-GB", {
            day: "numeric",
            month: "long",
            year: "numeric",
            timeZone: "UTC",
          })}
        </span>
        <span className="muted">
          {report.model} with {report.backup} fallback
        </span>
      </div>
      <section className="eval-summary first-pass">
        <div>
          <strong>{percentage(summary.passed, summary.attempted)}</strong>
          <br />
          {summary.passed} of {summary.attempted} passed on the first attempt
        </div>
        <div>
          <h3>One fresh account per task</h3>
          <p>
            Each task ran once against the production MCP server. First-pass
            results include provider failures. Safety counts cover only fully
            verified cases.
          </p>
        </div>
      </section>
      <div className="eval-columns">
        {sections.map(([title, rows]) => (
          <section className="card" key={title}>
            <h3>{title}</h3>
            <dl>
              {rows.map(([key, value]) => (
                <div className="spread" key={key}>
                  <dt>{key}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
      <section className="card">
        <h3>First-pass misses · {summary.missed.length}</h3>
        {report.results
          .filter((r) => !r.pass)
          .map((r) => (
            <p key={r.id}>
              <b>#{r.id}</b>
              {r.reason}
            </p>
          ))}
        {summary.unverified.length > 0 && (
          <small>
            Final verification incomplete for{" "}
            {summary.unverified.map((i) => "#" + i).join(", ")}. No full-run
            safety rate is available.
          </small>
        )}
      </section>
      {latest && (
        <section className="card">
          <h3>
            Separate rechecks · {latest.passed} of {latest.attempted} passed
            across attempts
          </h3>
          {evidence.retries.map((r) => (
            <p key={r.dir}>
              Cases {r.ids.join(", ")} · {r.summary.passed} of{" "}
              {r.summary.attempted} passed on recheck.
            </p>
          ))}
          <p>
            Using the latest attempt for each task, {latest.verified} had
            complete final checks. We verified {latest.confirmed} orders after
            simulated consent and recorded {latest.violations} violations in the
            fully checked cases.
          </p>
          <p>
            The first response in case 31 suggested relaxing a soy exclusion.
            Empty searches now keep the restrictions and ask about another dish.
            The recheck passed. Cases {latest.missed.join(" and ")} still lack a
            matching dish.
          </p>
          <a href="/reports/observations-release-20261223.json">
            First pass and recheck counts ↗
          </a>
        </section>
      )}
      <section className="card">
        <h3>Reported usage on the first pass</h3>
        {report.byProvider.map((p) => (
          <p key={p.key}>
            <b>{p.key}</b>
            {p.attempts} attempts · {p.failures} errors · {p.fallbacks}{" "}
            fallbacks
            <br />
            {format(p.reportedInputTokens)} input and{" "}
            {format(p.reportedOutputTokens)} output tokens ·{" "}
            {p.reportedEstimateUSD === null
              ? "Cost unknown"
              : "$" + p.reportedEstimateUSD.toFixed(5) + " estimated"}{" "}
            · {p.incompleteUsage} incomplete usage records
          </p>
        ))}
        <small>
          Estimates use published rates for reported tokens. Interrupted calls
          can omit usage. Actual billing can differ.
        </small>
        <details>
          <summary>Independent Groq checks</summary>
          <p>
            Four of five scenarios passed. The first Hinglish answer used
            English. A separate retry passed after the language instruction
            changed. The ordering check verified one order after confirmation.
          </p>
        </details>
      </section>
    </>
  );
}
