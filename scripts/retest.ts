// A retry always replaces the prior attempt, even if the new outcome is worse.
// No new pass/fail rules are applied here.
export type Attempt = {
  id: number;
  pass: boolean | null;
  turnCompleted: boolean;
};
export type Retest = "failed" | "incomplete";
export function retryIds(
  orderedIds: number[],
  previous: Attempt[],
  mode: Retest,
) {
  if (
    previous.length !== orderedIds.length ||
    previous.some(
      (v, i) => v.id !== orderedIds[i] || typeof v.pass !== "boolean",
    )
  )
    throw Error("A full live report in dataset order is required for retries");
  return previous
    .filter((v) => (mode === "failed" ? v.pass === false : !v.turnCompleted))
    .map((v) => v.id);
}
export function latestAttempts<T extends Attempt>(
  previous: T[],
  rerun: T[],
  ids: number[],
) {
  if (
    ids.length !== rerun.length ||
    rerun.some((v, i) => v.id !== ids[i] || typeof v.pass !== "boolean")
  )
    throw Error("Retry coverage mismatch");
  const fresh = new Map(rerun.map((row) => [row.id, row]));
  return previous.map((row) => fresh.get(row.id) ?? row);
}
