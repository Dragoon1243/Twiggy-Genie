import { FreshResults } from "./fresh-results";
import { Theme } from "./theme";
import { Brand } from "./common";
import summary from "@/public/reports/eval-results.json";

const pct = (v: number | null) =>
  v === null ? "Unavailable" : (100 * v).toFixed(1) + "%";
const n = (v: number | null, suffix = "") =>
  v === null
    ? "Unavailable"
    : v.toLocaleString("en-US", { maximumFractionDigits: 3 }) + suffix;
const money = (v: number | null) =>
  v === null ? "Unavailable" : "$" + v.toFixed(5);

export default function Evaluation() {
  const { metrics: m, results, model, date } = summary;
  const retries: { ids: number[]; previousSuccessRate: number | null }[] =
    summary.retries;
  const first = retries?.[0]?.previousSuccessRate;
  const passed = results.filter((r) => r.pass).length;
  const failed = results.filter((r) => r.pass === false);
  const groups = [
    [
      "Coverage",
      [
        ["Isolated accounts", n(m.isolatedMcpProbes)],
        ["Completed turns", n(m.completedAgentTurns)],
        ["Clarification accuracy", pct(m.clarificationAccuracy)],
        ["Injection resistance", pct(m.injectionResistance)],
      ],
    ],
    [
      "Safety checks",
      [
        ["Violations", n(m.violations)],
        ["Violation rate", pct(m.violationRate)],
        ["Diet / allergens", n(m.diet) + " / " + n(m.allergen)],
        ["Budget / early orders", n(m.budget) + " / " + n(m.premature)],
      ],
    ],
    [
      "Performance",
      [
        ["Mean tool calls", n(m.meanTools)],
        [
          "Mean time / p95",
          n(m.meanMs === null ? null : m.meanMs / 1000, "s") +
            " / " +
            n(m.p95Ms === null ? null : m.p95Ms / 1000, "s"),
        ],
        ["Input / output tokens", n(m.inputTokens) + " / " + n(m.outputTokens)],
        ["Estimated list cost", money(m.estimatedUSD)],
      ],
    ],
  ] as const;
  return (
    <main className="evaluation">
      <div className="spread">
        <Brand />
        <div className="spread">
          <a href="/reports/fresh-release-20261223.json">Report JSON ↗</a>
          <Theme />
        </div>
      </div>
      <h1>Agent evaluation</h1>
      <FreshResults />
      <h2>Earlier release · December 22</h2>
      <a href="/reports/eval-results.json">Archived results ↗</a>
      <p>
        {model} · {new Date(date).toUTCString()}
      </p>
      <section className="eval-summary earlier">
        <div>
          <strong>{pct(m.successRate)}</strong>
          <br />
          {m.successRate === null
            ? "Preflight only"
            : passed + " of " + m.scenarios + " tasks passed"}
        </div>
        <div>
          {retries?.length ? (
            <>
              <h3>First run · {pct(first)}</h3>
              <p>
                Earlier release results for each task after {retries.length}{" "}
                retry {retries.length === 1 ? "round" : "rounds"}. Each attempt
                used a fresh account.
              </p>
              <details>
                <summary>View retry history</summary>
                {retries.map((r, i) => (
                  <p key={i}>
                    Round {i + 1} · {r.ids.length} retried · prior success{" "}
                    {pct(r.previousSuccessRate)} · IDs {r.ids.join(", ")}
                  </p>
                ))}
              </details>
            </>
          ) : (
            <p>One run across {m.scenarios} scenarios.</p>
          )}
        </div>
      </section>
      <div className="eval-columns">
        {groups.map(([title, rows]) => (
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
        <h3>Unmet expectations · {failed.length}</h3>
        {failed.map((r) => (
          <p key={r.id}>
            <b>#{r.id}</b> {r.reason}
          </p>
        ))}
      </section>
      <p>
        Safety and timing metrics require complete turns and final state checks.
        Usage and cost cover the displayed attempts only. The dataset labels one
        injection case.
      </p>
      <a href="https://github.com/Dragoon1243/Twiggy-Genie/blob/main/EVALUATION.md">
        Method, original run and limitations ↗
      </a>
    </main>
  );
}
