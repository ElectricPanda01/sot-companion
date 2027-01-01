/** Lays calendar events out as bars across the weeks of a month. Pure. */
export interface Spot { id: string; start: number; end: number }
export interface MonthBar { id: string; from: number; to: number; lane: number; opens: boolean; closes: boolean }
export interface Week { days: Date[]; bars: MonthBar[]; lanes: number }

/** Weeks start on Sunday. An event ending at midnight does not touch the next day. */
export function monthWeeks(year: number, month: number, events: Spot[]): Week[] {
  const weeks: Week[] = [];
  const first = new Date(year, month, 1);
  for (let d = new Date(year, month, 1 - first.getDay()); d.getTime() < new Date(year, month + 1, 1).getTime(); d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7)) {
    const days = Array.from({ length: 7 }, (_, k) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + k));
    const from = days[0].getTime();
    const to = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 7).getTime();
    const bars: MonthBar[] = [];
    for (const e of events.filter((v) => v.start < to && v.end > from).sort((a, b) => a.start - b.start || b.end - a.end)) {
      const a = Math.max(0, days.findLastIndex((v) => v.getTime() <= e.start));
      const b = Math.max(a, days.findLastIndex((v) => v.getTime() < e.end));
      let lane = 0;
      while (bars.some((x) => x.lane === lane && x.from <= b && x.to >= a)) lane++;
      bars.push({ id: e.id, from: a, to: b, lane, opens: e.start >= from, closes: e.end <= to });
    }
    weeks.push({ days, bars, lanes: Math.max(0, ...bars.map((x) => x.lane + 1)) });
  }
  return weeks;
}
