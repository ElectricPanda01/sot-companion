import type { GradeStep, Item } from "./types.ts";

type P = Pick<Item, "kind" | "completed" | "value" | "threshold" | "target" | "grade" | "maxGrade" | "known">;

/** Percentages round down, and only a finished item may read 100. */
export function floorPercent(value: number, of: number, done = false): number {
  if (done) return 100;
  if (!(of > 0) || !(value > 0)) return 0;
  return Math.min(99, Math.floor((value / of) * 100));
}

export interface ProgressView {
  percent: number;
  /** False when there is nothing to count: a one-off feat, or a locked item without a target. */
  countable: boolean;
  text: string;
}

const n = (v: number) => v.toLocaleString("en-US");

export function progressOf(i: P): ProgressView {
  if (i.completed) return { percent: 100, countable: false, text: "Completed" };
  if (!i.known) return { percent: 0, countable: false, text: "Not synced" };
  if (i.kind === "achievement") {
    return i.value > 0 ? { percent: floorPercent(i.value, 100), countable: true, text: `${Math.floor(i.value)}%` } : { percent: 0, countable: false, text: "Not started" };
  }
  if (i.target > 1) return { percent: floorPercent(i.value, i.target), countable: true, text: `${n(i.value)} / ${n(i.target)}` };
  return { percent: 0, countable: false, text: "Not completed" };
}

/**
 * How full each grade segment is (0–1). The profile only reports the current grade, so earlier
 * grades are full, later ones empty, and the current one runs from the previous grade's target.
 */
export function gradeSegments(i: P, steps: GradeStep[] = []): number[] {
  const count = Math.max(1, i.maxGrade);
  if (i.completed) return Array(count).fill(1);
  if (count === 1) return [progressOf(i).percent / 100];
  const current = Math.max(1, i.grade);
  const from = steps.find((s) => s.grade === current - 1)?.need ?? 0;
  const span = i.threshold - from;
  const part = span > 0 ? Math.min(0.99, Math.max(0, (i.value - from) / span)) : 0;
  return Array.from({ length: count }, (_, k) => (k + 1 < current ? 1 : k + 1 === current ? part : 0));
}
