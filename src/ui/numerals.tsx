/**
 * The numbers on emblems. No free font has the game's round 0, barred 7 and flagged 5, so these were cut by hand
 * for this app in the same spirit. Digits are 110 units tall and Roman numerals 50, both with their own widths.
 */
const DIGITS: [width: number, path: string][] = [
  [106, "M55 3C86 0 106 21 106 54 106 88 84 110 51 110 20 110 0 89 0 57 0 25 23 4 55 3ZM57 13C34 11 17 27 17 54 17 82 32 101 55 101 77 101 91 84 91 58 91 32 79 15 57 13Z"],
  [42, "M25 0 30 3V97L42 103V110H3V103L14 97V21L0 25 1 17Z"],
  [76, "M6 32C4 12 20 0 41 0 62 0 73 12 72 29 71 51 46 70 25 94H59L69 82 76 86 70 110H1V100C24 76 55 52 55 29 55 17 49 10 39 10 28 10 22 17 22 29L14 34Z"],
  [70, "M5 3H62L66 9 41 42C60 45 71 57 71 76 71 98 53 112 27 111L2 108 0 89 7 87 13 99C37 106 54 95 54 76 54 58 40 51 18 54L16 47 42 15H17L11 25 3 23Z"],
  [88, "M60 0 66 4 22 62H49V34L64 25V62L84 57 88 64 80 75H64V97L75 103 73 110H38L37 103 49 97V75H3L0 66Z"],
  [78, "M13 3H62L73-5 70 20H27L23 43C52 36 78 46 78 73 78 99 56 112 29 110L4 113 1 90 8 87 15 99C41 104 61 95 61 73 61 55 43 49 12 56Z"],
  [86, ""],
  [74, "M4 0 9 7H74L71 19 53 49 66 48 63 60H46L32 95 27 111H10L13 95 29 60H19L22 50H35L52 21H15L9 33 0 30Z"],
  [76, "M39 2C57 0 69 10 68 26 67 38 61 45 52 50 67 56 77 66 77 82 76 100 59 111 39 110 16 110 0 98 0 80 0 66 10 57 25 51 14 46 8 38 9 26 10 12 22 3 39 2ZM39 11C30 11 25 17 25 26 26 36 33 42 43 46 49 42 53 35 53 26 53 17 47 11 39 11ZM35 57C23 62 16 70 17 82 18 94 27 101 39 101 52 101 60 94 60 83 59 71 49 63 35 57Z"],
  [86, "M43 0C69 0 86 18 86 46 86 82 64 105 31 113L26 106C33 103 32 98 29 92L40 97C56 92 66 80 69 63 61 72 51 76 39 76 16 75 0 60 0 38 0 16 18 0 43 0ZM43 10C27 10 17 20 17 37 17 54 27 66 43 66 59 66 69 54 69 38 69 20 59 10 43 10Z"],
];
DIGITS[6][1] = DIGITS[9][1]; // turned upside down below
const ROMANS: Record<string, [width: number, path: string]> = {
  I: [24, "M0 0H24V6L17 9V41L24 44V50H0V44L7 41V9L0 6Z"],
  V: [46, "M0 0H23V6L17 9 27 35 36 9 30 6V0H46V6L42 8 28 50H20L6 8 0 6Z"],
};

function Row({ marks, tall, x, y, height, most, fill, line }: { marks: [number, string, boolean][]; tall: number; x: number; y: number; height: number; most: number; fill: string; line?: string }) {
  const gap = tall * 0.07;
  const width = marks.reduce((w, [m]) => w + m + gap, -gap);
  const s = Math.min(height / tall, most / width);
  let at = 0;
  return (
    <g transform={`translate(${x - (width * s) / 2} ${y - (tall * s) / 2}) scale(${s})`} fill={fill} fill-rule="evenodd" stroke={line} stroke-width={line && 9} stroke-linejoin="round" paint-order="stroke">
      {marks.map(([w, d, flip]) => {
        const left = at;
        at += w + gap;
        return <path d={d} transform={flip ? `translate(${left + w} ${tall}) rotate(180)` : `translate(${left} 0)`} />;
      })}
    </g>
  );
}

/** A number centred on x, y. Long ones shrink to `most` units wide. */
export const Digits = ({ value, ...at }: { value: number; x: number; y: number; height: number; most: number; fill: string }) => <Row marks={[...String(value)].map((d) => [...DIGITS[+d], d === "6"])} tall={110} {...at} />;
/** One to five in Roman numerals, outlined. */
export const Roman = ({ value, ...at }: { value: number; x: number; y: number; height: number; fill: string; line?: string }) => <Row marks={[...["", "I", "II", "III", "IV", "V"][value]].map((c) => [...ROMANS[c], false])} tall={50} most={999} {...at} />;
