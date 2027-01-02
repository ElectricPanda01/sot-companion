/** Dashboard layout: where each block sits on desktop, and in what order blocks stack on a phone. Pure. */
export const COLUMNS = 12;
const MAX_ROWS = 60;

export const BLOCKS = [
  { id: "companies", title: "Trading Companies", minW: 3, minH: (w: number) => (w >= 6 ? 10 : 17) },
  { id: "pinned", title: "Pinned Commendations", minW: 3, minH: () => 6 },
  { id: "notes", title: "Notes", minW: 2, minH: () => 4 },
  { id: "hourglass", title: "Hourglass", minW: 2, minH: (w: number) => (w >= 5 ? 5 : 8) },
  { id: "events", title: "Events", minW: 3, minH: () => 8 },
  { id: "goals", title: "Goals", minW: 2, minH: () => 5 },
] as const;
export type BlockId = (typeof BLOCKS)[number]["id"];
export const blockInfo = (id: BlockId) => BLOCKS.find((b) => b.id === id)!;

export interface Block { id: BlockId; x: number; y: number; w: number; h: number; hidden: boolean }
export interface PhoneBlock { id: BlockId; hidden: boolean }
export interface Layout { desktop: Block[]; phone: PhoneBlock[] }

/** Fits 1536 by 864 without scrolling. */
export const DEFAULT_LAYOUT: Layout = {
  desktop: [
    { id: "companies", x: 0, y: 0, w: 9, h: 10, hidden: false },
    { id: "pinned", x: 0, y: 10, w: 9, h: 13, hidden: false },
    { id: "notes", x: 0, y: 23, w: 9, h: 5, hidden: false },
    { id: "hourglass", x: 9, y: 0, w: 3, h: 8, hidden: false },
    { id: "events", x: 9, y: 8, w: 3, h: 13, hidden: false },
    { id: "goals", x: 9, y: 21, w: 3, h: 7, hidden: false },
  ],
  phone: ["companies", "hourglass", "pinned", "events", "goals", "notes"].map((id) => ({ id: id as BlockId, hidden: false })),
};

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const byPlace = (a: Block, b: Block) => a.y - b.y || a.x - b.x;
export const minHeight = (id: BlockId, w: number) => blockInfo(id).minH(w);

/** Keeps a block inside the grid and no smaller than its content needs. */
function fit(b: Block): Block {
  const w = clamp(Math.round(b.w), blockInfo(b.id).minW, COLUMNS);
  return { ...b, w, h: clamp(Math.round(b.h), minHeight(b.id, w), MAX_ROWS), x: clamp(Math.round(b.x), 0, COLUMNS - w), y: Math.max(0, Math.round(b.y)) };
}

/** Drops blocks in order, each resting on whatever is already above it, so nothing overlaps and no gaps are left. */
function stack(order: Block[]): Map<BlockId, Block> {
  const out = new Map<BlockId, Block>();
  for (const b of order) {
    const above = [...out.values()].filter((p) => b.x < p.x + p.w && p.x < b.x + b.w);
    out.set(b.id, { ...b, y: Math.max(0, ...above.map((p) => p.y + p.h)) });
  }
  return out;
}
const restack = (blocks: Block[], order: Block[]) => {
  const placed = stack(order);
  return blocks.map((b) => placed.get(b.id) ?? b);
};
export const compact = (blocks: Block[]) => restack(blocks, blocks.filter((b) => !b.hidden).sort(byPlace));

/** Moves or resizes one block. It trades places with another once it covers half of it. */
export function changeBlock(blocks: Block[], id: BlockId, patch: Partial<Pick<Block, "x" | "y" | "w" | "h">>): Block[] {
  const old = blocks.find((v) => v.id === id);
  if (!old || old.hidden) return blocks;
  // A block can't grow past the right edge: its left edge stays where it is.
  const b = fit({ ...old, ...patch, w: patch.w === undefined ? old.w : Math.min(patch.w, COLUMNS - old.x) });
  const edge = b.y > old.y ? b.y + b.h : b.y;
  const others = blocks.filter((v) => !v.hidden && v.id !== id).sort(byPlace);
  const first = others.filter((v) => v.y + v.h / 2 <= edge);
  return restack(blocks, [...first, b, ...others.filter((v) => !first.includes(v))]);
}

/** One keyboard step: a column left or right, or past the next block up or down. */
export function nudge(blocks: Block[], id: BlockId, dx: number, dy: number): Block[] {
  const b = blocks.find((v) => v.id === id);
  if (!b) return blocks;
  if (dx) return changeBlock(blocks, id, { x: b.x + dx });
  for (let step = 1; step <= MAX_ROWS && b.y + dy * step >= 0; step++) {
    const next = changeBlock(blocks, id, { y: b.y + dy * step });
    if (next.find((v) => v.id === id)!.y !== b.y) return next;
  }
  return blocks;
}

export function setHidden(blocks: Block[], id: BlockId, hidden: boolean): Block[] {
  const bottom = Math.max(0, ...blocks.filter((b) => !b.hidden && b.id !== id).map((b) => b.y + b.h));
  return compact(blocks.map((b) => (b.id === id ? { ...b, hidden, y: hidden ? b.y : bottom } : b)));
}

/** Phone order taken from the desktop: top to bottom, then left to right. */
export function phoneFromDesktop(desktop: Block[]): PhoneBlock[] {
  return [...desktop].sort((a, b) => Number(a.hidden) - Number(b.hidden) || byPlace(a, b)).map(({ id, hidden }) => ({ id, hidden }));
}

/** Puts one entry of a list at another place. */
export function moveItem<T extends { id: string }>(list: T[], id: string, to: number): T[] {
  const from = list.findIndex((b) => b.id === id);
  if (from < 0) return list;
  const out = [...list];
  const [b] = out.splice(from, 1);
  out.splice(clamp(to, 0, out.length), 0, b);
  return out;
}

/** Turns anything stored or sent into a usable layout: unknown blocks go, missing ones come back. */
export function cleanLayout(input: any): Layout {
  const pick = (list: unknown, id: BlockId): any => (Array.isArray(list) ? list.find((b) => b?.id === id) : undefined);
  const num = (v: unknown, fallback: number) => (Number.isFinite(v) ? (v as number) : fallback);
  const desktop = DEFAULT_LAYOUT.desktop.map((d) => {
    const b = pick(input?.desktop, d.id);
    return b ? fit({ id: d.id, x: num(b.x, d.x), y: clamp(num(b.y, d.y), 0, 500), w: num(b.w, d.w), h: num(b.h, d.h), hidden: b.hidden === true }) : d;
  });
  const known = new Set<string>(BLOCKS.map((b) => b.id));
  const order: PhoneBlock[] = [];
  for (const b of Array.isArray(input?.phone) ? input.phone : [])
    if (known.has(b?.id) && !order.some((o) => o.id === b.id)) order.push({ id: b.id, hidden: b.hidden === true });
  for (const b of DEFAULT_LAYOUT.phone) if (!order.some((o) => o.id === b.id)) order.push(b);

  return { desktop: compact(desktop), phone: order };
}
