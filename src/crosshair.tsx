/** The crosshair in the middle of the screen. Every style leaves its exact middle open or marks it with a dot. */
import type { ComponentChildren } from "preact";
import type { Cross, CrossStyle } from "../shared/overlay.ts";

const ring = (r: number, w: number) => `M${-r},0a${r},${r} 0 1 0 ${2 * r},0a${r},${r} 0 1 0 ${-2 * r},0ZM${w - r},0a${r - w},${r - w} 0 1 1 ${2 * (r - w)},0a${r - w},${r - w} 0 1 1 ${-2 * (r - w)},0Z`;
const around = (n: number, draw: ComponentChildren, from = 0) => Array.from({ length: n }, (_, k) => <g transform={`rotate(${from + (k * 360) / n})`}>{draw}</g>);

/* Plain ones are drawn in whole pixels, so their lines stay sharp. */
const thick = (s: number) => Math.max(2, Math.round(s / 24) * 2);
const Arms = ({ s }: { s: number }) => {
  const [t, gap] = [thick(s), Math.max(2, Math.round(s * 0.15))];
  return <>{around(4, <rect x={-t / 2} y={-s / 2} width={t} height={s / 2 - gap} />)}</>;
};
const Point = ({ s }: { s: number }) => <rect x={-thick(s) / 2} y={-thick(s) / 2} width={thick(s)} height={thick(s)} />;

/* The others are drawn 100 wide. A darker half gives them their edge. */
const Big = ({ s, children }: { s: number; children: ComponentChildren }) => <g transform={`scale(${s / 100})`}>{children}</g>;
const Ray = ({ d, half }: { d: string; half: string }) => (
  <>
    <path d={d} />
    <path class="half" d={half} />
  </>
);
const Cutlass = () => (
  <>
    <path d="M-3.5 27C-6 4-5-22 7-49C9-26 7 4 3.5 27Z" />
    <path class="half" d="M0 27C0 4 2-24 7-49C9-26 7 4 3.5 27Z" />
    <path d="M-2.6 29h5.2v14h-5.2zM-11 26h20c6 0 7 15-5 18l-1-3.5c7-2 7-10 3-10h-17z" />
    <circle cy="45" r="4" />
  </>
);

const DRAW: Record<CrossStyle, (s: number) => ComponentChildren> = {
  cross: (s) => <Arms s={s} />,
  aimed: (s) => [<Arms s={s} />, <Point s={s} />],
  dot: (s) => <circle r={Math.max(1.5, s / 6)} />,
  circle: (s) => [<path d={ring(s / 2, thick(s))} />, <Point s={s} />],
  compass: (s) => (
    <Big s={s}>
      <path d={ring(31, 4)} />
      {around(4, <Ray d="M0-35L6-19L0-13L-6-19Z" half="M0-35L6-19L0-13Z" />, 45)}
      {around(4, <Ray d="M0-50L8-17L0-10L-8-17Z" half="M0-50L8-17L0-10Z" />)}
      <circle r="3.5" />
    </Big>
  ),
  wheel: (s) => (
    <Big s={s}>
      {around(8, <path d="M-2-14V-38C-4-42-3-49 0-50C3-49 4-42 2-38V-14Z" />)}
      <path d={ring(34, 7)} />
      <path d={ring(16, 5)} />
      <circle r="3.5" />
    </Big>
  ),
  cutlasses: (s) => (
    <Big s={s}>
      <mask id="open" maskUnits="userSpaceOnUse" x="-60" y="-60" width="120" height="120">
        <rect x="-60" y="-60" width="120" height="120" fill="#fff" />
        <circle r="10" fill="#000" stroke="none" />
      </mask>
      <g mask="url(#open)">
        <g transform="rotate(-45)">
          <Cutlass />
        </g>
        <g transform="rotate(45) scale(-1 1)">
          <Cutlass />
        </g>
      </g>
      <circle r="3.5" />
    </Big>
  ),
  skull: (s) => (
    <Big s={s}>
      <path fill-rule="evenodd" d="M0-48C27-48 40-29 38-8C37 5 30 11 25 15V29C25 34 21 36 17 36H-17C-21 36-25 34-25 29V15C-30 11-37 5-38-8C-40-29-27-48 0-48ZM-17-21a10 10 0 1 0 .1 0ZM17-21a10 10 0 1 0 .1 0ZM0-9L8 8H-8ZM-10 22h3v14h-3ZM-1.5 22h3v14h-3ZM7 22h3v14h-3Z" />
      <circle r="2.5" />
    </Big>
  ),
};

/** `size` is for pickers, which draw every style equally large. */
export const Crosshair = ({ cross, size = cross.size }: { cross: Pick<Cross, "style" | "color" | "solid" | "size">; size?: number }) => (
  <svg class="cross" aria-hidden="true" width={size} height={size} viewBox={`${-size / 2} ${-size / 2} ${size} ${size}`} style={{ color: cross.color, opacity: cross.solid / 100 }}>
    {DRAW[cross.style](size)}
  </svg>
);
