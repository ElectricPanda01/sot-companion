/**
 * Emblems drawn the way the game shows them: the level in the middle, the distinction on a ribbon at the bottom,
 * and progress to the next level as the bright part of the rim, clockwise from the top.
 * The frames are this app's own drawings after the game's; the small company marks are the files in public/emblems.
 */
import type { ComponentChildren } from "preact";
import { useId } from "preact/hooks";
import type { Guild } from "../../shared/types.ts";

const ROMAN = ["", "I", "II", "III", "IV", "V"];
const CREAM = "#f1ead6";

/* Outlines on a 200 by 200 canvas, clockwise from the top centre. */
const ROUND = "M100 4 126 8 130 5 152 17 170 32 186 54 184 60 194 78 196 104 190 128 182 144 176 142 162 166 158 196 112 192 104 197 98 192 42 196 38 166 22 142 17 146 8 122 4 98 8 72 18 50 34 28 56 12 62 15 78 7Z";
const SQUARE = "M100 6 150 4 155 11 161 4 195 6 193 74 188 79 194 86 195 128 190 134 195 140 194 194 66 193 58 188 52 195 6 194 8 62 14 56 7 50 5 6 44 7 48 12 54 6Z";
const HEXAGON = "M100 4 114 11 112 16 120 15 191 51 192 94 187 99 192 105 191 152 138 178 134 184 128 183 100 197 82 188 76 190 70 181 9 152 8 110 13 104 8 98 9 51 70 20 78 21 80 14Z";
const BANNER = "M74 5 126 5 128 25 186 49 187 82 195 92 190 112 194 124 187 134 187 156 158 169 160 196 40 196 42 169 13 156 13 134 6 122 10 108 5 92 13 80 14 49 72 25Z";
const STAR = "M100 3 120 23 126 19 142 17 154 27 150 42 162 50 161 57 197 100 158 150 154 158 161 168 158 192 116 187 100 198 84 187 42 192 39 168 46 158 42 150 3 100 39 57 38 50 50 42 46 27 58 17 74 19 80 23Z";
const HEPTAGON = "M100 4 128 17 134 25 140 21 183 45 190 60 197 104 186 130 176 151 160 165 162 195 112 192 104 197 97 192 38 195 40 165 24 151 12 128 3 104 10 60 17 45 72 15Z";
const COG = "M100 4 144 4 155 22 180 24 180 48 196 58 196 95 191 100 197 106 196 143 180 153 178 178 153 179 143 196 57 196 47 179 22 178 20 153 4 143 4 104 8 98 4 92 4 58 20 48 20 24 45 22 56 4Z";
const SHIELD = "M100 3 130 9 158 8 166 18 181 42 191 90 189 132 182 160 158 172 158 190 112 197 100 193 88 197 42 190 42 172 18 160 11 132 9 90 19 42 34 18 42 8 70 9Z";

/** The part of the canvas swept clockwise from the top, `p` from 0 to 1. */
function sweep(p: number) {
  if (p >= 1) return "M-50-50H250V250H-50Z";
  const at = (a: number) => `${100 + 200 * Math.sin(a)} ${100 - 200 * Math.cos(a)}`;
  const steps = Math.ceil(p * 12);
  return `M100 100 100-100 ${Array.from({ length: steps }, (_, k) => at(((k + 1) / steps) * p * 2 * Math.PI)).join(" ")}Z`;
}

const inset = (s: number, y = 100) => `translate(100 ${y}) scale(${s}) translate(-100 -${y})`;
const Both = ({ children }: { children: ComponentChildren }) => (
  <>
    <g>{children}</g>
    <g transform="matrix(-1 0 0 1 200 0)">{children}</g>
  </>
);
const Mark = ({ id, x = 100, y = 34, size = 36, pale }: { id: string; x?: number; y?: number; size?: number; pale?: boolean }) => <image class={pale ? "pale" : undefined} href={`/emblems/${id}.png`} x={x - size / 2} y={y - size / 2} width={size} height={size} />;
const Bone = ({ at, fill = "#b9a98a", line = "#15120f" }: { at: string; fill?: string; line?: string }) => (
  <path transform={at} d="M-5-17C-14-16-15-27-7-27-7-35 5-34 2-27 11-30 14-18 5-17L5 17C14 18 11 30 2 27 5 34-7 35-7 27-15 27-14 16-5 17Z" fill={fill} stroke={line} stroke-width="3" />
);

interface Look {
  shape: string;
  rim: string;
  dim: string;
  /** Rim of a finished company. */
  full?: string;
  plate: string;
  ribbon: string;
  /** Numeral on the ribbon. */
  ink: string;
  art: ComponentChildren;
  /** Shown instead of the level once it can't rise any further. */
  symbol: ComponentChildren;
}
const LOOKS: Record<string, Look> = {
  "gold-hoarders": {
    shape: ROUND, rim: "#e3bf4c", dim: "#5d5138", full: "#77643a", plate: "#33261c", ribbon: "#48b98f", ink: "#f3ec55",
    art: (
      <>
        <Both>
          <path d="M82 26C62 28 44 42 36 58L46 68C54 54 66 44 82 40Z" fill="#3f9d7c" stroke="#15120f" stroke-width="3" />
          <path d="M34 72C28 88 28 104 32 118" fill="none" stroke="#3f9d7c" stroke-width="8" />
          <path d="M52 62 42 56M44 78 31 74M42 96 28 97M45 114 32 119M52 130 42 139" stroke="#e7dc4a" stroke-width="5" />
        </Both>
        <circle cx="100" cy="94" r="48" fill="#241a14" stroke="#8d7440" stroke-width="3" />
        <Mark id="gold-hoarders" y={33} size={40} />
      </>
    ),
    symbol: (
      <g fill="#e9df4a" stroke="#241a14" stroke-width="3" stroke-linejoin="round">
        <path d="M70 92C70 70 80 66 100 66 120 66 130 70 130 92Z" />
        <path d="M68 92H132V120L128 124H72L68 120Z" />
        <path d="M78 68V122M122 68V122M68 92H132" fill="none" stroke-width="4" />
        <path d="M92 86H108V102L100 108 92 102Z" />
      </g>
    ),
  },
  "order-of-souls": {
    shape: HEXAGON, rim: "#e0606b", dim: "#6a2c34", full: "#a8454e", plate: "#3a1a24", ribbon: "#c3545f", ink: "#5ff0cd",
    art: (
      <>
        <Both>
          <path d="M94 24 30 57V112C40 100 52 80 62 66L88 48Z" fill="#a33b47" stroke="#200c12" stroke-width="3" />
          <path d="M44 54 38 92M58 47 50 76M72 40 64 60" stroke="#d98a8f" stroke-width="5" />
          <path d="M30 122 52 116 50 146 32 138Z" fill="#c9a8ad" stroke="#200c12" stroke-width="3" />
          <path d="M56 82 64 68M52 108 58 96" stroke="#45d9b6" stroke-width="5" />
        </Both>
        <path d="M100 50 146 76V122L120 138H80L54 122V76Z" fill="#26111a" />
        <path d="M100 18 116 28V44L108 50V58H92V50L84 44V28Z" fill="#45d9b6" stroke="#200c12" stroke-width="3" />
        <path d="M100 25 110 35 100 45 90 35Z" fill="#200c12" />
        <path d="M100 30 105 35 100 40 95 35Z" fill="#45d9b6" />
      </>
    ),
    symbol: (
      <g fill="#45d9b6" stroke="#200c12" stroke-width="3" stroke-linejoin="round">
        <path d="M100 62C120 62 128 74 126 88 125 96 119 98 118 102V112H82V102C81 98 75 96 74 88 72 74 80 62 100 62Z" />
        <path d="M84 84 97 86 95 96 86 97ZM116 84 103 86 105 96 114 97ZM100 97 104 104H96Z" fill="#200c12" stroke="none" />
        <path d="M92 103V112M100 105V112M108 103V112" />
        <path d="M78 126 124 108 132 112 88 130Z" />
      </g>
    ),
  },
  "merchant-alliance": {
    shape: SQUARE, rim: "#00b9ec", dim: "#0c6077", full: "#0f7a97", plate: "#0b3742", ribbon: "#1b94b5", ink: "#9fe9ff",
    art: (
      <>
        <g fill="none" stroke="#1698ba" stroke-width="6">
          <path d="M28 68V28H68M132 28H172V68M172 134V172H152M48 172H28V134" />
          <path d="M40 66V40H64M136 40H160V66M160 134V158M40 134V158" stroke="#127c98" stroke-width="5" />
        </g>
        <path d="M76 47 58 53 47 76V120L58 142H142L153 120V76L142 53 124 47Z" fill="#0a2c36" />
        <Both>
          <path d="M78 41 54 47 39 74V122L54 148" fill="none" stroke="#a8702c" stroke-width="5" />
          <path d="M80 50 61 55 48 78V118L60 142" fill="none" stroke="#d9ccab" stroke-width="5" />
        </Both>
        <circle cx="100" cy="38" r="20" fill="#0b3742" />
        <Mark id="merchant-alliance" y={37} size={40} pale />
      </>
    ),
    symbol: <Mark id="merchant-alliance" y={96} size={72} />,
  },
  "reapers-bones": {
    shape: BANNER, rim: "#f04a30", dim: "#4f4450", full: "#75616f", plate: "#15100f", ribbon: "#c33a12", ink: "#ffc928",
    art: (
      <>
        <Both>
          <path d="M76 42 38 60V150L66 164" fill="none" stroke="#c2340f" stroke-width="11" />
          <path d="M78 53 50 67V146L66 155" fill="none" stroke="#f0a92a" stroke-width="5" />
          <path d="M20 86 30 76 44 80 46 94 38 100 42 128 34 146 28 130 30 104 20 98Z" fill="#8c8276" stroke="#15100f" stroke-width="3" />
        </Both>
        <path d="M62 72 78 66 90 72 100 66 110 72 122 66 138 72 136 104 124 132H76L64 104Z" fill="#33281a" />
        <path d="M76 12H124V58L100 70 76 58Z" fill="#8a5b22" stroke="#15100f" stroke-width="3" />
        <path d="M82 12H118V58L108 54 100 64 92 54 82 58Z" fill="#d2390f" />
        <path d="M90 20H110L102 34 110 48H90L98 34ZM96 24 100 31 104 24Z" fill="#ffc928" fill-rule="evenodd" />
      </>
    ),
    symbol: (
      <g>
        <Bone at="translate(100 100) rotate(-45) scale(1.02)" fill="#ffc928" line="#241a10" />
        <Bone at="translate(100 100) rotate(45) scale(1.02)" fill="#ffc928" line="#241a10" />
      </g>
    ),
  },
  "athenas-fortune": {
    shape: STAR, rim: "#12f3cd", dim: "#3f6a68", full: "#3c8f85", plate: "#1b1c33", ribbon: "#0f857c", ink: "#9ff8e8",
    art: (
      <>
        <Both>
          <path d="M72 48 32 100 54 134" fill="none" stroke="#136f6c" stroke-width="12" />
          <path d="M78 58 46 100 62 126" fill="none" stroke="#25c7b2" stroke-width="5" />
        </Both>
        <Mark id="athenas-fortune" y={38} size={42} />
      </>
    ),
    symbol: <Mark id="athenas-fortune" y={98} size={78} />,
  },
  "hunters-call": {
    shape: HEPTAGON, rim: "#9fcad8", dim: "#45626a", full: "#64858d", plate: "#1a282a", ribbon: "#a8956e", ink: "#eef0e2",
    art: (
      <>
        <circle cx="100" cy="96" r="52" fill="#121d1f" />
        <Both>
          <path d="M80 34C42 44 26 102 62 148" fill="none" stroke="#120f0b" stroke-width="17" />
          <path d="M80 34C42 44 26 102 62 148" fill="none" stroke="#a48a5e" stroke-width="12" />
          <path d="M80 34C42 44 26 102 62 148" fill="none" stroke="#5d4a30" stroke-width="12" stroke-dasharray="5 9" />
        </Both>
        <circle cx="100" cy="35" r="20" fill="#1a282a" />
        <Mark id="hunters-call" y={35} size={38} pale />
      </>
    ),
    symbol: <Mark id="hunters-call" y={96} size={76} />,
  },
  "servants-of-the-flame": {
    shape: COG, rim: "#ff7d2e", dim: "#413e44", plate: "#0c0b0c", ribbon: "", ink: "",
    art: (
      <>
        <path d={COG} transform={inset(0.66)} fill="none" stroke="#35343a" stroke-width="16" />
        <Bone at="translate(54 52) rotate(45) scale(.95)" />
        <Bone at="translate(146 52) rotate(-45) scale(.95)" />
        <Bone at="translate(54 148) rotate(-45) scale(.95)" />
        <path d="M134 138H148V152H134Z" fill="#f09a52" />
        <Mark id="servants-of-the-flame" y={160} size={44} />
      </>
    ),
    symbol: <Mark id="servants-of-the-flame" y={92} size={84} />,
  },
  "guardians-of-fortune": {
    shape: COG, rim: "#9673ff", dim: "#3b2e5c", plate: "#140d20", ribbon: "", ink: "",
    art: (
      <>
        <path d={COG} transform={inset(0.72)} fill="none" stroke="#3c2a66" stroke-width="18" />
        <path d="M54 50H67V63H54ZM133 50H146V63H133ZM54 134H67V147H54ZM133 134H146V147H133Z" fill="#1fd09a" />
        <Mark id="guardians-of-fortune" y={160} size={44} />
      </>
    ),
    symbol: <Mark id="guardians-of-fortune" y={92} size={84} />,
  },
};

function Frame({ shape, rim, dim, plate, progress, gap = 0.84, label, children, class: cls = "" }: { shape: string; rim: string; dim: string; plate: string; progress: number; gap?: number; label: string; children: ComponentChildren; class?: string }) {
  const id = useId();
  return (
    <svg class={`crest ${cls}`} viewBox="0 0 200 200" role="img" aria-label={label}>
      <clipPath id={id}>
        <path d={sweep(progress)} />
      </clipPath>
      <path d={shape} fill={dim} />
      {progress > 0 && (
        <g clip-path={`url(#${id})`}>
          <path d={shape} fill={rim} />
        </g>
      )}
      <path d={shape} transform={inset(gap + 0.03)} fill="#0b0b0d" />
      <path d={shape} transform={inset(gap - 0.02)} fill={plate} />
      {children}
    </svg>
  );
}

const Level = ({ children, y = 97 }: { children: number; y?: number }) => {
  const size = [64, 64, 64, 50, 40][String(children).length] ?? 36;
  return (
    <text x="100" y={y + size * 0.36} font-size={size} fill={CREAM} class="lv">
      {children}
    </text>
  );
};
const Ribbon = ({ fill, ink, text, y = 0, size = 30 }: { fill: string; ink: string; text: string; y?: number; size?: number }) => (
  <g transform={`translate(0 ${y})`}>
    <Both>
      <path d="M62 150 46 148 48 168 36 176 40 183 66 181Z" fill={fill} stroke="#0e0c0d" stroke-width="4" stroke-linejoin="round" />
      <path d="M62 150 46 148 48 168 36 176 40 183 66 181Z" fill="#0006" />
    </Both>
    <path d="M56 139Q100 131 144 139L141 175Q100 167 59 175Z" fill={fill} stroke="#0e0c0d" stroke-width="4" stroke-linejoin="round" />
    <text x="100" y={153 + size * 0.36} font-size={size} fill={ink} class="lv">
      {text}
    </text>
  </g>
);

export function CompanyCrest({ id, level, distinction, progress, maxed }: { id: string; level: number; distinction: number; progress: number; maxed: boolean }) {
  const l = LOOKS[id];
  if (!l) return null;
  const label = maxed ? (distinction ? `Distinction ${distinction}, finished` : "Finished") : `Level ${level}${distinction ? `, distinction ${distinction}` : ""}, ${Math.floor(progress * 100)}% to the next level`;
  return (
    <Frame shape={l.shape} rim={l.rim} dim={maxed ? (l.full ?? l.rim) : l.dim} plate={l.plate} progress={maxed ? 0 : progress} label={label} class={maxed ? "maxed" : ""}>
      {l.art}
      {maxed ? l.symbol : <Level>{level}</Level>}
      {distinction > 0 && l.ribbon && <Ribbon fill={l.ribbon} ink={l.ink} text={ROMAN[distinction]} />}
    </Frame>
  );
}

/* Guilds pick their colours and icon in the game, which describes both in words. */
const TINTS: [RegExp, string][] = [
  [/navy/i, "#4a6fb5"], [/blue/i, "#3f9fc4"], [/teal|turquoise|cyan|aqua/i, "#35b3a5"], [/green|olive|lime/i, "#67ad5c"], [/beige|khaki|cream|tan\b|sand/i, "#cbbf75"], [/yellow|gold/i, "#e2c443"],
  [/orange|amber/i, "#e08a3c"], [/pink|magenta/i, "#db7fae"], [/red|crimson|maroon/i, "#cc5148"], [/purple|violet|lilac|lavender/i, "#9a74d6"], [/brown|bronze/i, "#a87a50"], [/white|silver/i, "#cfd6d8"], [/gr[ea]y/i, "#9aa5aa"], [/black/i, "#7b8186"],
];
const tintOf = (words: string) => TINTS.find(([re]) => re.test(words.split(",")[0]))?.[1] ?? TINTS.find(([re]) => re.test(words))?.[1] ?? "#9fb3b8";

const Jester = (
  <>
    <g stroke="#0d1119" stroke-width="2.500" stroke-linejoin="round">
      <path d="M90 84C84 68 94 58 110 62 104 66 105 76 109 84L100 94Z" />
      <path d="M100 104 80 101C81 89 73 88 69 101 60 86 69 69 84 75 94 79 99 88 100 104Z" />
      <path d="M100 104 120 101C119 89 127 88 131 101 140 86 131 69 116 75 106 79 101 88 100 104Z" />
      <path d="M81 106Q100 100 119 106L117 113Q100 107 83 113Z" />
    </g>
    <circle cx="68" cy="107" r="4.500" />
    <circle cx="132" cy="107" r="4.500" />
    <circle cx="114" cy="62" r="4.500" />
    <path d="M85 116Q100 110 115 116L117 125 110 131V140L105 136 100 141 95 136 90 140V131L83 125ZM88 121 96 122 93 128ZM112 121 104 122 107 128ZM100 128 103 133H97Z" fill-rule="evenodd" />
  </>
);
const Revellers = (
  <>
    <circle cx="88" cy="88" r="7" />
    <circle cx="112" cy="88" r="7" />
    <path d="M80 96 68 84 72 79 84 90 94 96V116L98 142H90L87 122 82 142H74L80 116Z" />
    <path d="M120 96 132 84 128 79 116 90 106 96V116L102 142H110L113 122 118 142H126L120 116Z" />
    <path d="M58 74 70 68 76 79 64 85ZM142 74 130 68 124 79 136 85Z" />
    <path d="M94 100H106V107H94Z" />
  </>
);
const Skull = (
  <path d="M100 76C120 76 128 88 126 102 125 110 118 112 117 116V130L108 126 100 131 92 126 83 130V116C82 112 75 110 74 102 72 88 80 76 100 76ZM84 98 96 100 94 110 86 111ZM116 98 104 100 106 110 114 111ZM100 112 104 119H96Z" fill-rule="evenodd" />
);
const guildIcon = (words: string) => (/jester/i.test(words) ? Jester : /tankard|figures/i.test(words) ? Revellers : Skull);

export function GuildCrest({ g }: { g: Guild }) {
  const tint = tintOf(g.colours);
  const mix = (p: number, c: string) => `color-mix(in oklab, ${tint} ${p}%, ${c})`;
  const level = g.level - g.distinction * 100;
  return (
    <Frame shape={SHIELD} rim={tint} dim={mix(34, "#101722")} plate="#08090b" progress={g.progress} gap={0.87} label={`Level ${g.level}, ${Math.floor(g.progress * 100)}% to the next level`}>
      <g fill={mix(72, "#08090b")} stroke="none">
        <Both>
          <path d="M28 63H70L62 73H36ZM38 28C48 34 49 48 44 59H30C37 50 37 38 32 31ZM56 34C64 40 65 50 61 59H49C55 51 54 43 50 37Z" />
          <path d="M26 78C40 74 46 82 40 90 36 96 28 94 26 104L34 106C36 98 50 98 50 86 50 76 38 70 26 72Z" opacity=".75" />
          <path d="M36 108 44 104 52 108 54 116 46 120 38 118ZM30 122H54L58 134 52 148 42 154 32 148 26 134ZM36 134 42 140 48 133 46 144 38 144Z" fill-rule="evenodd" />
        </Both>
        <path d="M72 28 76 24 128 50 124 56ZM128 28 124 24 72 50 76 56Z" />
        <path d="M100 16C110 16 114 22 113 29L108 33V39H92V33L87 29C86 22 90 16 100 16ZM92 27H97V31H93ZM108 27H103V31H107Z" fill-rule="evenodd" stroke="#08090b" stroke-width="2" />
      </g>
      <path d="M60 158V92Q62 66 84 62H116Q138 66 140 92V158Z" fill={mix(34, "#0d1119")} stroke="#08090b" stroke-width="5" />
      <g fill={CREAM} transform="translate(0 4)">
        {guildIcon(g.icon)}
      </g>
      {g.distinction > 0 && (
        <>
          <path d="M80 50H120L130 61 120 73H80L70 61Z" fill={mix(70, "#000")} stroke="#08090b" stroke-width="4" />
          <text x="100" y="69" font-size="19" fill="#08090b" class="lv">
            {ROMAN[g.distinction]}
          </text>
        </>
      )}
      <Ribbon fill={mix(55, "#fff")} ink="#0c0d10" text={String(level)} y={7} size={32} />
    </Frame>
  );
}

/**
 * The crow's nest pennant at one emissary grade. It grows longer and gains notches with every grade, which is how
 * other crews read it from afar.
 */
export function Pennant({ grade }: { grade: number }) {
  const length = 46 + grade * 30;
  const step = length / (grade + 1);
  const top = 14;
  const edge = (x: number) => 54 - (x / length) * 12;
  const cuts = Array.from({ length: grade }, (_, k) => {
    const x = 14 + length - (k + 1) * step;
    return `${x + 7} ${edge(x - 14)} ${x} ${edge(x - 14) - 15} ${x - 7} ${edge(x - 14)}`;
  });
  return (
    <svg class="pennant" viewBox="0 0 216 72" aria-hidden="true">
      <path d="M9 4V70" stroke="var(--ink-2)" stroke-width="6" />
      <path d={`M14 ${top} ${14 + length} ${top + 6} ${14 + length - 14} ${top + 18} ${14 + length} ${edge(length)} ${cuts.join(" ")} 14 54Z`} fill="var(--c)" stroke="color-mix(in oklab, var(--c) 45%, #000)" stroke-width="3" stroke-linejoin="round" />
      <path d="M36 22 44 34 36 46 28 34Z" fill="var(--on-buff)" opacity=".8" />
    </svg>
  );
}
