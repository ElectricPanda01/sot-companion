/**
 * Emblems drawn after the ones in the game: the level in the middle, the distinction on a ribbon at the bottom, and
 * progress to the next level as the bright part of the rim, clockwise from the top.
 * They are this app's own drawings. The small company marks are the files in public/emblems.
 */
import type { ComponentChildren } from "preact";
import { useId } from "preact/hooks";
import type { Guild } from "../../shared/types.ts";
import { Digits, Roman } from "./numerals.tsx";

const CREAM = "#eeead9";

/** The area swept clockwise from the top around a centre, `p` from 0 to 1. */
function sweep(p: number, [x, y]: [number, number]) {
  const at = (a: number) => `${x + 500 * Math.sin(a)} ${y - 500 * Math.cos(a)}`;
  const steps = Math.max(1, Math.ceil(p * 12));
  return `M${x} ${y} ${x} ${y - 500} ${Array.from({ length: steps }, (_, k) => at(((k + 1) / steps) * p * 2 * Math.PI)).join(" ")}Z`;
}

/** Draws something and its mirror image, left and right of x. */
const Both = ({ x, children }: { x: number; children: ComponentChildren }) => (
  <>
    <g>{children}</g>
    <g transform={`matrix(-1 0 0 1 ${2 * x} 0)`}>{children}</g>
  </>
);
const Mark = ({ id, x, y, size, pale }: { id: string; x: number; y: number; size: number; pale?: boolean }) => <image class={pale ? "pale" : undefined} href={`/emblems/${id}.png`} x={x - size / 2} y={y - size / 2} width={size} height={size} />;
/** A bone from one point to another. */
function Bone({ from, to, fat = 9, fill, line = "#121013" }: { from: [number, number]; to: [number, number]; fat?: number; fill: string; line?: string }) {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const l = Math.hypot(dx, dy);
  const end = (s: number) => `L${l - s} ${-fat * 0.7} ${l - s * 0.7} ${-fat * 1.7} ${l - s * 0.2} ${-fat * 1.6} ${l} ${-fat * 0.5} ${l - s * 0.15} 0 ${l} ${fat * 0.7} ${l - s * 0.3} ${fat * 1.7} ${l - s * 0.8} ${fat * 1.5} ${l - s} ${fat * 0.7}`;
  const s = fat * 2;
  return (
    <path
      transform={`translate(${from.join(" ")}) rotate(${(Math.atan2(dy, dx) * 180) / Math.PI})`}
      d={`M${s} ${-fat * 0.7}${end(s)}L${s} ${fat * 0.7} ${s * 0.7} ${fat * 1.7} ${s * 0.2} ${fat * 1.5} 0 ${fat * 0.5} ${s * 0.2} 0 0 ${-fat * 0.7} ${s * 0.3} ${-fat * 1.7} ${s * 0.8} ${-fat * 1.5}Z`}
      fill={fill}
      stroke={line}
      stroke-width="5"
      stroke-linejoin="round"
      paint-order="stroke"
    />
  );
}
/** A band with a dark edge, open at both ends. */
const Band = ({ d, w, c, line = "#15101a" }: { d: string; w: number; c: string; line?: string }) => (
  <g fill="none" stroke-linejoin="miter">
    <path d={d} stroke={line} stroke-width={w + 10} />
    <path d={d} stroke={c} stroke-width={w} />
  </g>
);

interface Look {
  /** Middle of the emblem. Every path is in the same 480 unit wide space. */
  at: [number, number];
  shape: string;
  rim: string;
  dim: string;
  /** Rim once the company is finished. */
  full?: string;
  width?: number;
  /** The outline the rim follows, without the small nicks, which would otherwise show on its inner side too. */
  line?: string;
  plate: [top: string, bottom: string];
  edge: string;
  ribbon?: { y: number; main: string; tail: string; trim: string; ink: string };
  level: [x: number, y: number, height: number];
  art: ComponentChildren;
  /** Shown instead of the level once it can't rise any further. */
  symbol: ComponentChildren;
  /** What the symbol covers: left, top, right, bottom. With it, symbols of finished companies get one size and place. */
  box?: [number, number, number, number];
}
/** Bounds of a company mark, whose picture has clear space around it. */
const markBox = (x: number, y: number, size: number, [l, t, r, b]: number[]): Look["box"] => [x + (l - 0.5) * size, y + (t - 0.5) * size, x + (r - 0.5) * size, y + (b - 0.5) * size];

const SYMBOL = { height: 116, width: 146, up: 10 };
/** Scales a symbol to the shared height and centers it, a little above the middle to clear the ribbon. */
function Symbol({ look: { at, symbol, box } }: { look: Look }) {
  if (!box) return <>{symbol}</>;
  const [l, t, r, b] = box;
  const k = Math.min(SYMBOL.height / (b - t), SYMBOL.width / (r - l));
  return <g transform={`translate(${at[0]} ${at[1] - SYMBOL.up}) scale(${k}) translate(${-(l + r) / 2} ${-(t + b) / 2})`}>{symbol}</g>;
}

/** Leaves of the Hunter's Call wreath: two strands twisting up the left side. */
const WREATH = Array.from({ length: 10 }, (_, k) => {
  const a = ((206 + k * 14) * Math.PI) / 180;
  const at = (r: number) => `${(278 + r * Math.sin(a)).toFixed(1)} ${(222 - r * Math.cos(a)).toFixed(1)}`;
  const turn = (a * 180) / Math.PI - 270;
  return { a: `translate(${at(163)}) rotate(${turn + 20})`, b: `translate(${at(143)}) rotate(${turn + 20})` };
});

const LOOKS: Record<string, Look> = {
  "reapers-bones": {
    at: [272, 240],
    shape: "M188 12 236 10 241 16 262 13 272 18 286 12 347 18 351 32 345 68 481 124 487 158 482 168 501 181 507 212 500 232 494 237 498 290 489 300 486 322 470 331 477 372 462 384 396 412 410 432 418 466 330 464 318 456 272 462 258 452 240 462 190 462 186 469 132 466 136 444 148 414 78 380 62 366 65 314 50 306 46 276 51 238 38 210 40 184 62 164 60 128 78 114 150 88 190 76 199 66Z",
    rim: "#e8452a", dim: "#4d434e", full: "#6e6072", width: 27, plate: ["#2a2024", "#171420"], edge: "#16131d",
    ribbon: { y: 363, main: "#c9330b", tail: "#8f2413", trim: "#e7b64a", ink: "#f2cf52" },
    level: [272, 246, 108],
    art: (
      <>
        <Both x={272}>
          <Band d="M232 84 104 138V318L92 366 176 402" w={20} c="#c2380f" />
          <Band d="M232 112 122 156V322L104 350 156 374" w={13} c="#e7b64a" />
        </Both>
        <path d="M176 166 212 153 238 162 272 186 308 160 336 151 368 164 352 206 384 262 372 304 346 330H198L170 304 162 254 190 206Z" fill="#3d3120" />
        <path d="M190 206 162 254 170 304 198 330H346L372 304 384 262 372 240Q270 300 176 232Z" fill="#1c1a22" />
        <Both x={272}>
          <path d="M116 186 138 170 153 180 150 212 128 236 113 222Z" fill="#8f8d84" stroke="#16131d" stroke-width="6" />
          <path d="M74 184 88 167 108 176 114 208 104 232 110 262 90 306 74 303 84 254 76 228 68 204Z" fill="#8f8d84" stroke="#16131d" stroke-width="6" />
          <path d="M108 246 132 252 138 286 156 322 138 316 118 288Z" fill="#8f8d84" stroke="#16131d" stroke-width="6" />
          <path d="M80 188 90 174 102 182 100 206 84 208ZM110 232 130 236 132 250 108 244ZM122 190 138 178 144 186 130 204Z" fill="#b8b6ab" />
        </Both>
        <path d="M216 48 236 42 242 132 226 136ZM326 48 308 42 302 132 318 136Z" fill="#7b6a3f" stroke="#16131d" stroke-width="6" />
        <path d="M238 42H306L304 142 290 148 282 138 272 158 260 142 240 132Z" fill="#ee3a14" stroke="#16131d" stroke-width="6" />
        <path d="M252 64H292L278 88 292 110H252L266 88Z" fill="none" stroke="#f3c244" stroke-width="7" />
        <path d="M262 106 272 94 282 106Z" fill="#f3c244" />
      </>
    ),
    symbol: (
      <>
        <Bone from={[320, 198]} to={[220, 300]} fat={13} fill="#f0bf30" line="#1c1a22" />
        <Bone from={[220, 198]} to={[320, 300]} fat={13} fill="#f0bf30" line="#1c1a22" />
      </>
    ),
    box: [209, 187, 331, 311],
  },
  "gold-hoarders": {
    at: [278, 254],
    shape: "M278 18 332 24 346 48 356 38 402 60 442 92 478 140 502 195 513 250 508 310 490 362 462 406 422 440 426 470 420 483 338 485 331 466 325 483 300 490 222 488 150 486 132 490 128 455 136 435 100 400 73 350 81 344 62 310 46 268 45 236 49 195 61 168 92 110 140 66 200 34 248 21Z",
    line: "M278 18 332 24 402 60 442 92 478 140 502 195 513 250 508 310 490 362 462 406 422 440 420 485 300 490 222 488 150 486 132 490 128 455 136 435 100 400 73 350 62 310 46 268 45 236 49 195 61 168 92 110 140 66 200 34 248 21Z",
    rim: "#d9bd45", dim: "#5a5138", full: "#5f5638", width: 26, plate: ["#3b2c29", "#33252a"], edge: "#241a1b",
    ribbon: { y: 386, main: "#4fce9c", tail: "#35906e", trim: "#e5dc4e", ink: "#eee75a" },
    level: [278, 246, 104],
    art: (
      <>
        <Both x={278}>
          <path d="M134 134C160 98 200 74 242 68L244 102C206 108 176 124 152 156L134 148Z" fill="#4dae86" stroke="#241a1b" stroke-width="6" />
          <path d="M144 138C172 108 206 92 243 87" fill="none" stroke="#e5dc4e" stroke-width="7" />
          <path d="M108 142 128 134 138 150 168 162 150 184 118 188 124 168Z" fill="#35906e" stroke="#241a1b" stroke-width="6" />
          <path d="M128 322 146 344 190 342 150 394 116 386 130 366 104 352Z" fill="#35906e" stroke="#241a1b" stroke-width="6" />
          <path d="M102 172 128 177 128 206M102 318 128 312 128 286" fill="none" stroke="#e5dc4e" stroke-width="7" />
          <path d="M104 203 117 216 104 229 90 216ZM98 243 107 253 98 263 89 253ZM104 281 117 294 104 308 90 294Z" fill="#e5dc4e" />
        </Both>
        <path d="M222 138 206 160 160 186 138 238 150 292 176 332H384L410 292 420 236 400 186 356 156 330 150 318 134 300 152H262L244 142Z" fill="#6f4519" />
        <path d="M138 238 150 292 176 332H384L410 292 420 236Q280 306 138 238Z" fill="#3b2423" />
        <path d="M222 138 206 160 160 186 138 238 150 292 176 332M384 332 410 292 420 236 400 186 356 156 330 150 318 134 300 152H262L244 142 222 138" fill="none" stroke="#8a5620" stroke-width="5" />
        <path fill-rule="evenodd" d="M281 50 301 74 288 96V138H274V130L257 133V121L274 118V111L260 113V102L274 99V96L261 74ZM281 64 272 75 281 86 290 75Z" fill="#eee75a" stroke="#33252a" stroke-width="7" paint-order="stroke" />
      </>
    ),
    symbol: (
      <g fill="#eee75a">
        <path fill-rule="evenodd" d="M232 192 252 186 262 192H296L306 186 328 192 352 236H210ZM248 204 240 222H262L272 212H288L298 222H322L312 204 298 206 288 200H270L262 206ZM281 212 288 220 281 228 274 220Z" />
        <path fill-rule="evenodd" d="M208 244H354V280H336V286H226V280H208ZM232 254V278H240L246 262V278H256V254ZM266 254 272 274 281 284 291 274 296 254ZM306 254V278H316V262L322 278H330V254Z" />
        <path d="M218 294H344V302H218Z" />
      </g>
    ),
    box: [208, 186, 354, 302],
  },
  "merchant-alliance": {
    at: [284, 234],
    shape: "M52 4 200 8 286 3 364 6 394 30 402 6 514 5 517 130 512 210 517 290 506 310 516 326 520 462 342 460 302 465 54 462 52 320 58 206 50 110 62 104 52 96Z",
    line: "M52 4 200 8 286 3 364 6 514 5 517 130 512 210 517 290 520 462 342 460 302 465 54 462 52 320 58 206 50 110Z",
    rim: "#0cbcec", dim: "#0a6272", full: "#0a7288", width: 25, plate: ["#0b3e48", "#0a353f"], edge: "#0b3e48",
    ribbon: { y: 360, main: "#1b93bd", tail: "#0b6a80", trim: "#35c5ea", ink: "#8fdcf0" },
    level: [284, 222, 110],
    art: (
      <>
        <Both x={284}>
          <path d="M110 74H176V104H142V140H110ZM110 388H170V360H142V324H110Z" fill="#0b6f84" />
          <path d="M106 142V69H188M106 320V392H170" fill="none" stroke="#1ba9cc" stroke-width="10" />
          <path d="M132 142V94H172M132 320V366H150" fill="none" stroke="#0b3e48" stroke-width="7" />
          <Band d="M224 72H196L182 116 114 164V296L184 340" w={10} c="#b87a30" line="#0a353f" />
          <Band d="M236 92H208L196 126 139 174V286L196 326" w={12} c="#d9cfb8" line="#0a353f" />
          <path d="M214 142 172 176V232" fill="none" stroke="#12616c" stroke-width="9" />
        </Both>
        <circle cx="284" cy="80" r="50" fill="#0b3e48" />
        <Mark id="merchant-alliance" x={284} y={78} size={104} pale />
      </>
    ),
    symbol: <Mark id="merchant-alliance" x={284} y={222} size={170} />,
    box: markBox(284, 222, 170, [0.147, 0.013, 0.85, 0.984]),
  },
  "order-of-souls": {
    at: [272, 233],
    shape: "M271 1 300 12 462 78 471 73 506 96 503 180 507 190 506 355 384 412 404 436 418 458 330 462 308 452 284 464 262 451 240 464 136 462 130 432 150 410 38 358 41 186 50 178 38 168 38 96Z",
    line: "M271 1 300 12 462 78 506 96 503 180 506 355 384 412 404 436 418 458 330 462 308 452 284 464 262 451 240 464 136 462 130 432 150 410 38 358 41 186 38 96Z",
    rim: "#e0606b", dim: "#5c2a32", full: "#7d3136", width: 27, plate: ["#43212e", "#2c1724"], edge: "#3a1a26",
    ribbon: { y: 360, main: "#bd5f66", tail: "#9b3b43", trim: "#d0bccb", ink: "#35e0bb" },
    level: [272, 222, 104],
    art: (
      <>
        <Both x={272}>
          <path d="M86 126 166 92 190 74 218 78 208 118 152 158 86 206Z" fill="#a84047" stroke="#3a1a26" stroke-width="5" />
          <path d="M114 116 112 184M146 102 142 162M176 86 168 144" stroke="#3a1a26" stroke-width="5" />
          <path d="M88 270 158 312 186 352 150 368 90 330Z" fill="#a84047" stroke="#3a1a26" stroke-width="5" />
          <path d="M108 288 124 352M134 302 156 360" stroke="#3a1a26" stroke-width="5" />
          <path d="M86 206 104 188 156 152 158 164 110 198 88 218ZM176 124 192 120 186 134 174 136Z" fill="#22e3bb" />
          <path d="M112 334 130 352 128 362 114 352Z" fill="#22e3bb" />
        </Both>
        <path d="M206 118 238 102 302 98 326 118 370 132 402 200 390 268 350 306H192L154 268 142 206 176 148Z" fill="#3f4a44" stroke="#3a1a26" stroke-width="12" stroke-linejoin="round" />
        <path d="M143 212 154 268 192 306H350L390 268 401 206Q276 282 143 212Z" fill="#2b2029" />
        <Both x={272}>
          <path d="M88 214 118 204 124 272 96 254Z" fill="#c9b6c6" stroke="#3a1a26" stroke-width="5" />
          <path d="M105 212V256" stroke="#3a1a26" stroke-width="6" />
          <circle cx="146" cy="216" r="8" fill="#22e3bb" stroke="#3a1a26" stroke-width="5" />
        </Both>
        <path fill-rule="evenodd" d="M254 42 290 42 310 64 302 88 288 92 284 110 272 104 260 110 256 92 242 88 232 64ZM248 67 271 52 294 67 271 84Z" fill="#22e3bb" stroke="#3a1a26" stroke-width="8" paint-order="stroke" />
        <path d="M262 67 271 60 280 67 271 74Z" fill="#22e3bb" />
      </>
    ),
    symbol: (
      <path
        fill-rule="evenodd"
        d="M272 142 308 148 322 172 319 204 310 216 300 220 302 240 290 250 281 244 272 254 262 244 253 250 241 240 244 220 233 216 224 204 222 172 236 148ZM236 190 260 186 264 204 248 214 236 206ZM308 190 284 186 280 204 296 214 308 206ZM272 210 280 226H264ZM284 142 280 166 288 180 284 166 292 144Z"
        fill="#22e3bb"
      />
    ),
    box: [222, 142, 322, 254],
  },
  "hunters-call": {
    at: [278, 232],
    shape: "M278 1 330 22 345 42 358 35 462 90 469 130 513 205 505 245 509 262 484 330 462 382 415 405 426 440 418 462 330 456 300 465 262 458 215 462 140 462 132 455 138 405 106 388 76 330 48 290 44 215 56 160 88 92 95 76Z",
    line: "M278 1 330 22 462 90 469 130 513 205 505 245 509 262 484 330 462 382 415 405 426 440 418 462 330 456 300 465 262 458 215 462 140 462 132 455 138 405 106 388 76 330 48 290 44 215 56 160 88 92Z",
    rim: "#93bfcd", dim: "#4d646a", full: "#64838c", width: 26, plate: ["#182b2e", "#15282b"], edge: "#15282b",
    ribbon: { y: 360, main: "#a39468", tail: "#7b6a46", trim: "#cdbf92", ink: "#b9c9d6" },
    level: [278, 220, 110],
    art: (
      <>
        <Both x={278}>
          {WREATH.map(({ a, b }, k) => (
            <g stroke="#15282b" stroke-width="4">
              <path transform={a} d="M3-33C13-14 11 12-3 33-13 12-11-14 3-33Z" fill={k % 2 ? "#7d6539" : "#b0a170"} />
              <path transform={b} d="M3-31C12-13 10 11-3 31-12 11-10-13 3-31Z" fill={k % 2 ? "#b0a170" : "#7d6539"} />
            </g>
          ))}
        </Both>
        <path d="M172 182C190 134 232 112 278 112 324 112 366 134 384 182" fill="none" stroke="#4d4526" stroke-width="9" />
        <circle cx="278" cy="70" r="47" fill="#182b2e" />
        <Mark id="hunters-call" x={278} y={70} size={96} pale />
      </>
    ),
    symbol: <Mark id="hunters-call" x={278} y={222} size={170} />,
    box: markBox(278, 222, 170, [0.013, 0.037, 0.988, 0.963]),
  },
  "athenas-fortune": {
    at: [278, 238],
    shape: "M278 20 330 73 385 52 398 80 392 120 430 130 446 165 462 185 500 232 475 280 430 330 398 345 390 362 411 375 412 445 345 440 300 442 278 456 250 438 200 445 142 447 150 370 160 350 128 325 120 310 58 233 90 185 118 160 130 125 160 128 158 90 175 60 190 50 220 80Z",
    rim: "#14f5d3", dim: "#6b7f7d", full: "#2ba894", width: 15, plate: ["#25203c", "#201c34"], edge: "#1b1830",
    ribbon: { y: 360, main: "#0d7a70", tail: "#0c5360", trim: "#19cfc0", ink: "#45d0c6" },
    level: [278, 228, 108],
    art: (
      <>
        <Both x={278}>
          <path d="M206 100 116 232 196 330" fill="none" stroke="#0f6d68" stroke-width="20" />
          <path d="M182 168 146 232 186 282" fill="none" stroke="#0f6d68" stroke-width="12" />
          <path d="M202 138 140 232 186 290" fill="none" stroke="#2bcabc" stroke-width="5" />
        </Both>
        <path d="M278 46 326 96 278 150 230 96Z" fill="#25203c" />
        <Mark id="athenas-fortune" x={278} y={103} size={80} />
      </>
    ),
    symbol: <Mark id="athenas-fortune" x={278} y={232} size={170} />,
    box: markBox(278, 232, 170, [0.041, 0.013, 0.959, 0.988]),
  },
  "servants-of-the-flame": {
    at: [283, 259],
    shape: "M190 38 376 38 408 78 468 80 470 135 504 182 498 262 504 330 470 370 468 440 396 440 376 481 182 480 150 442 102 440 100 375 64 330 69 258 62 180 100 140 102 80 160 78Z",
    rim: "#ff7d2f", dim: "#433f46", width: 34, plate: ["#0f0e10", "#0f0e10"], edge: "#0f0e10",
    level: [283, 250, 108],
    art: (
      <>
        <g fill="none" stroke="#39363d" stroke-width="28" stroke-linejoin="miter">
          <path d="M238 103H318M127 218V302M427 228V308L400 330V388L352 398 330 418" />
        </g>
        <Bone from={[224, 100]} to={[126, 204]} fat={11} fill="#bfb692" />
        <Bone from={[336, 104]} to={[442, 212]} fat={11} fill="#bfb692" />
        <Bone from={[128, 322]} to={[222, 418]} fat={11} fill="#bfb692" />
        <path d="M138 118 152 112 166 120 160 138 144 136ZM182 160 198 154 208 168 196 186 180 176ZM400 120 416 116 428 128 420 140 404 138ZM362 166 378 162 384 176 372 186 360 178ZM178 344 200 334 208 346 192 362 180 358ZM138 380 156 374 164 388 152 402 138 396Z" fill="#8d8561" />
        <path d="M358 334H381V357H358Z" fill="#ef9a4f" />
        <Mark id="servants-of-the-flame" x={281} y={396} size={92} />
      </>
    ),
    symbol: <Mark id="servants-of-the-flame" x={283} y={240} size={180} />,
  },
  "guardians-of-fortune": {
    at: [277, 259],
    shape: "M186 38 370 38 402 76 462 80 464 134 498 180 500 230 494 260 499 330 464 366 462 440 396 440 372 481 192 480 150 442 98 440 96 372 58 328 62 262 56 180 96 136 98 80 156 76Z",
    rim: "#9b7bfb", dim: "#3d3250", width: 34, plate: ["#170d22", "#170d22"], edge: "#170d22",
    level: [277, 250, 108],
    art: (
      <>
        <path d="M206 105H352L374 136 418 140 420 186 436 210V308L420 332 418 376 374 382 350 418H208L184 382 138 376 136 332 120 308V210L136 186 138 140 184 136Z" fill="none" stroke="#3f2d68" stroke-width="29" />
        <path d="M172 158 198 162 196 186 174 184ZM352 160 378 157 376 184 353 186ZM172 334 197 332 198 358 174 360ZM352 332 377 334 376 360 353 358Z" fill="#22c99a" />
        <Mark id="guardians-of-fortune" x={278} y={394} size={92} />
      </>
    ),
    symbol: <Mark id="guardians-of-fortune" x={277} y={240} size={180} />,
  },
};

interface FrameProps { look: Pick<Look, "at" | "shape" | "line" | "rim" | "dim" | "width" | "plate" | "edge">; half?: number; progress: number; label: string; children: ComponentChildren; class?: string }
/** The rim is a stroke along the shape, cut off at its edge, so it is equally wide all the way round. */
function Frame({ look: { at, shape, line = shape, rim, dim, width = 27, plate, edge }, half = 241, progress, label, children, class: cls = "" }: FrameProps) {
  const id = useId();
  return (
    <svg class={`crest ${cls}`} viewBox={`${at[0] - half} ${at[1] - half} ${2 * half} ${2 * half}`} role="img" aria-label={label}>
      <defs>
        <clipPath id={`${id}s`}>
          <path d={shape} />
        </clipPath>
        <clipPath id={`${id}p`}>
          <path d={sweep(progress, at)} />
        </clipPath>
        <linearGradient id={`${id}g`} x1="0" y1="0" x2="0" y2="1">
          <stop stop-color={plate[0]} />
          <stop offset="1" stop-color={plate[1]} />
        </linearGradient>
      </defs>
      <g clip-path={`url(#${id}s)`}>
        <path d={shape} fill={`url(#${id}g)`} />
        <path d={line} fill="none" stroke={edge} stroke-width={width * 2 + 18} />
        {children}
        <path d={line} fill="none" stroke={dim} stroke-width={width * 2} />
        {progress > 0 && <path d={line} fill="none" stroke={rim} stroke-width={width * 2} clip-path={`url(#${id}p)`} />}
      </g>
    </svg>
  );
}

/** The ribbon with the distinction, folded back at both ends. */
const Ribbon = ({ x, y, main, tail, trim, ink, line, value }: NonNullable<Look["ribbon"]> & { x: number; line: string; value: number }) => (
  <g transform={`translate(${x} ${y})`} stroke={line} stroke-width="7" stroke-linejoin="round">
    <Both x={0}>
      <path d="M-94-2-118 4-112 60-130 66H-66V34Z" fill={tail} />
      <path d="M-128-4-92-9V6L-122 9ZM-124 62-68 59-64 72-122 74Z" fill={trim} stroke-width="5" />
    </Both>
    <path d="M-90-32Q-88-41-80-41 0-50 80-41 88-41 88-32L86 41Q0 32-88 41Z" fill={main} />
    <g stroke="none">
      <Roman value={value} x={0} y={-2} height={54} fill={ink} line={line} />
    </g>
  </g>
);

export function CompanyCrest({ id, level, distinction, progress, maxed }: { id: string; level: number; distinction: number; progress: number; maxed: boolean }) {
  const l = LOOKS[id];
  if (!l) return null;
  const label = maxed ? (distinction ? `Distinction ${distinction}, finished` : "Finished") : `Level ${level}${distinction ? `, distinction ${distinction}` : ""}, ${Math.floor(progress * 100)}% to the next level`;
  const [x, y, height] = l.level;
  return (
    <Frame look={maxed ? { ...l, dim: l.full ?? l.rim } : l} progress={maxed ? 0 : progress} label={label} class={maxed ? "maxed" : ""}>
      {l.art}
      {maxed ? <Symbol look={l} /> : <Digits value={level} x={x} y={y} height={height} most={196} fill={CREAM} />}
      {distinction > 0 && l.ribbon && <Ribbon {...l.ribbon} x={l.at[0]} line={l.edge} value={distinction} />}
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
    <path d="M198 330C188 298 206 274 236 277 262 280 272 298 279 314 262 300 250 296 240 301 222 305 206 314 198 330Z" />
    <path d="M226 262C225 245 244 238 264 243 292 251 302 276 304 301L287 310C281 291 270 283 252 283 263 270 250 258 226 262Z" />
    <path d="M294 310C302 288 326 276 346 285 367 296 374 318 371 340 361 322 349 309 334 307 319 305 308 314 300 325Z" />
    <circle cx="194" cy="346" r="11" />
    <circle cx="217" cy="260" r="10" />
    <circle cx="373" cy="352" r="10" />
    <path d="M285 311 297 323 285 335 273 323Z" />
    <path fill-rule="evenodd" d="M241 350C240 336 256 327 270 336L285 347 300 336C314 327 331 336 331 350 331 364 320 369 314 375L312 390 304 386 299 399 292 392 286 405 279 392 271 399 267 386 258 390 256 375C250 369 241 364 241 350ZM256 349 271 346 275 356 264 367 255 360ZM315 349 300 346 296 356 307 367 316 360ZM285 364 292 376H278Z" />
  </>
);
const Revellers = (
  <>
    <circle cx="262" cy="274" r="13" />
    <path d="M298 268 312 260 326 268 322 284 308 288 299 281Z" />
    <path d="M192 240 216 254 206 278 182 264ZM371 240 347 254 357 278 381 264Z" />
    <path d="M222 268 234 292 252 290H274L280 306 272 330 276 348 290 396 276 398 262 352 250 398 234 396 240 350 226 356 222 344 246 330 250 308 228 300 210 274Z" />
    <path d="M342 268 330 292 302 290 288 300 290 332 288 356 292 398 308 398 312 366 322 392 336 388 328 340 330 308 352 276Z" />
  </>
);
const Skull = <path fill-rule="evenodd" d="M284 242C330 242 350 272 345 306 342 326 326 330 324 340V374L304 364 284 378 264 364 244 374V340C242 330 226 326 223 306 218 272 238 242 284 242ZM246 296 274 300 270 324 250 326ZM322 296 294 300 298 324 318 326ZM284 330 294 346H274Z" />;
const guildIcon = (words: string) => (/jester/i.test(words) ? Jester : /tankard|figures/i.test(words) ? Revellers : Skull);

const GUILD: Pick<Look, "at" | "shape" | "width"> = {
  at: [283, 293],
  shape: "M282 20 340 30 406 50 462 40 482 78 512 130 531 200 537 270 531 360 514 462 441 503V560L366 548 322 567H242L200 548 122 560V503L52 464 35 360 29 270 35 200 54 130 84 78 104 40 160 50 228 28Z",
  width: 27,
};

export function GuildCrest({ g }: { g: Guild }) {
  const tint = tintOf(g.colours);
  const mix = (p: number, c: string) => `color-mix(in oklab, ${tint} ${p}%, ${c})`;
  const ink = "#07080a";
  const main = mix(84, "#1a2228");
  const soft = mix(36, ink);
  return (
    <Frame look={{ ...GUILD, rim: tint, dim: mix(30, "#121a26"), plate: [ink, ink], edge: ink }} half={285} progress={g.progress} label={`Level ${g.level}, ${Math.floor(g.progress * 100)}% to the next level`}>
      <path d="M166 74Q284 34 400 74L338 106H228Z" fill={mix(20, ink)} />
      <Both x={283}>
        {/* Ship */}
        <path d="M90 176 98 132 120 98 118 168ZM126 96 132 76 146 84Z" fill={soft} />
        <path d="M126 84 150 88Q160 104 156 118L128 120Q136 102 126 84ZM122 124 160 122Q170 142 164 160L128 164Q138 144 122 124Z" fill={main} />
        <path d="M84 176 112 180 154 176 212 126 216 131 172 184 150 192 92 190Z" fill={main} />
        {/* Tentacle */}
        <path d="M66 198C84 186 106 190 112 204 118 220 104 234 90 228M64 206C60 236 78 254 104 258 124 260 142 266 150 282M112 200C126 198 142 204 148 190" fill="none" stroke={soft} stroke-width="13" stroke-linecap="round" />
        {/* Jar with a grin */}
        <path d="M62 290 78 270 82 286 74 294ZM102 284 122 262 118 292 108 296ZM84 400 98 408 92 424 82 414ZM136 400 122 408 128 426 138 414Z" fill={main} />
        <path d="M74 308 118 296 126 314 120 322 144 346C152 372 138 394 112 396 86 396 72 376 76 350L86 334 78 328Z" fill={main} />
        <path d="M84 356 92 346 98 358 106 344 114 356 124 342 130 354 140 350C140 372 130 386 112 386 96 386 86 374 84 356ZM80 318 120 306 122 311 83 323Z" fill={ink} />
        <path d="M96 374 104 366 110 376 118 364 124 374 112 381Z" fill={main} />
        <path d="M76 428 156 450V482L92 458Z" fill={soft} />
      </Both>
      <path d="M163 424V268Q164 212 214 198H352Q402 212 403 268V424Z" fill={mix(32, "#141a22")} stroke={ink} stroke-width="8" />
      {/* Skull over crossed cutlasses */}
      <Both x={283}>
        <path d="M222 92Q234 82 246 94L312 138 300 148 236 104 228 110 218 104Z" fill={main} stroke={ink} stroke-width="5" paint-order="stroke" />
      </Both>
      <path fill-rule="evenodd" d="M283 50C300 50 307 62 304 76L296 82V94H270V82L262 76C259 62 266 50 283 50ZM268 70 279 71 277 80 269 79ZM298 70 287 71 289 80 297 79Z" fill={main} stroke={ink} stroke-width="6" paint-order="stroke" />
      {g.distinction > 0 && (
        <>
          <path d="M207 176 218 187 207 198 196 187ZM359 176 370 187 359 198 348 187Z" fill={soft} />
          <path d="M283 146 338 172V206L283 232 228 206V172Z" fill={main} stroke={ink} stroke-width="8" />
          <Roman value={g.distinction} x={283} y={189} height={42} fill={ink} />
        </>
      )}
      <g fill="#fdfcec" transform={g.distinction ? undefined : "translate(0 -24)"}>
        {guildIcon(g.icon)}
      </g>
      <g stroke={ink} stroke-width="7" stroke-linejoin="round">
        <Both x={283}>
          <path d="M150 436 200 420 208 516 152 530Z" fill={mix(50, "#3a3f42")} />
        </Both>
        <path d="M200 428Q283 444 366 428L362 522Q283 548 204 522Z" fill={mix(50, "#e9ecdf")} />
      </g>
      <Digits value={g.level - g.distinction * 100} x={283} y={485} height={66} most={140} fill={ink} />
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
