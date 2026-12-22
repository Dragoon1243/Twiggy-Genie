import { expect, it } from "vitest";
import { retryIds, latestAttempts } from "../scripts/retest";
const source = [
  { id: 1, pass: true, turnCompleted: true },
  { id: 2, pass: false, turnCompleted: true },
  { id: 3, pass: false, turnCompleted: false },
];
it("retries every failed case and keeps failed retries in dataset order", () => {
  const ids = retryIds([1, 2, 3], source, "failed");
  expect(ids).toEqual([2, 3]);
  expect(retryIds([1, 2, 3], source, "incomplete")).toEqual([3]);
  const next = [
    { id: 2, pass: false, turnCompleted: false },
    { id: 3, pass: true, turnCompleted: true },
  ];
  expect(latestAttempts(source, next, ids)).toEqual([source[0], ...next]);
  expect(source[1].turnCompleted).toBe(true);
});
it("refuses reordered, unmeasured or partial attempts", () => {
  expect(() => retryIds([1, 3, 2], source, "failed")).toThrow();
  expect(() =>
    retryIds([1], [{ id: 1, pass: null, turnCompleted: false }], "failed"),
  ).toThrow();
  expect(() => latestAttempts(source, [source[2]], [2, 3])).toThrow();
});
