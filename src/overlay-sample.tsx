/** Made-up content for the preset editor, so every block has something to show. Built like the real blocks in overlay.tsx. */
import type { ComponentChildren } from "preact";
import type { BlockId } from "../shared/overlay.ts";

const Coin = ({ of, v, up }: { of: string; v: string; up?: string }) => (
  <div class="pair coins">
    <span class="num">
      <img src={`/currency/${of}.svg`} alt="" />
      {v}
    </span>
    {up && <span class="up num">{up}</span>}
  </div>
);
const Pair = ({ a, b, plain }: { a: string; b: string; plain?: boolean }) => (
  <div class="pair">
    <b>{a}</b>
    <b class={plain ? "num" : "num time"}>{b}</b>
  </div>
);
const Bar = ({ p }: { p: number }) => (
  <div class="zone" style={{ "--p": `${p}%` }}>
    <u />
  </div>
);
const Aim = ({ name, p }: { name: string; p: number }) => (
  <div class="aim">
    <div class="pair">
      <span>{name}</span>
      <b class="num">{p}%</b>
    </div>
    <Bar p={p} />
  </div>
);

const FULL: Record<BlockId, ComponentChildren> = {
  money: (
    <div class="plate money">
      <Coin of="gold" v="91,412,650" up="+412,650" />
      <Coin of="doubloons" v="12,480" up="+45" />
      <Coin of="ancient-coins" v="1,310" />
      <div class="below">
        <div class="pair">
          <span class="num clock">
            <i class="dot" />
            1:42:08
          </span>
          <span class="num">243K an hour</span>
        </div>
        <small>Synced 4 minutes ago</small>
      </div>
    </div>
  ),
  rush: (
    <div class="plate">
      <Pair a="Gold Rush" b="38:12" />
      <small>Starts at 5:00 PM</small>
    </div>
  ),
  cooking: (
    <div class="plate">
      <div class="pan serve">
        <div class="pair">
          <b>Trophy Fish</b>
          <span class="say">
            <small>Burns in</small> <b class="num time">1:04</b>
          </span>
        </div>
        <div class="zone" style={{ "--z": "50%", "--p": "64%" }}>
          <i />
          <u />
        </div>
      </div>
    </div>
  ),
  watch: (
    <div class="plate">
      <Pair a="Fort of Fortune" b="12:47" />
      <small>3:10 left to beat your best</small>
    </div>
  ),
  event: (
    <div class="plate">
      <Pair a="Gold & Glory" b="2 d 4 h" plain />
      <small>Ends Sunday, 2:00 AM</small>
    </div>
  ),
  pins: (
    <div class="plate">
      <Aim name="Your closest pin" p={92} />
      <Aim name="The one after it" p={78} />
    </div>
  ),
  level: (
    <div class="plate">
      <Pair a="Order of Souls" b="84%" plain />
      <Bar p={84} />
      <small class="under">Next is level 63</small>
    </div>
  ),
  goals: (
    <div class="plate">
      <div class="tick">
        <span>Sell during Gold Rush</span>
      </div>
      <div class="tick ok">
        <span>Finish a Fort of Fortune</span>
      </div>
    </div>
  ),
  unlocks: (
    <div class="plate">
      <b>2 Commendations</b>
      <small class="name">One you finished</small>
      <small class="name">And another</small>
    </div>
  ),
  hourglass: (
    <div class="plate">
      <Pair a="Hourglass" b="66%" />
      <div class="pair">
        <span class="num">4 won, 2 lost</span>
        <small>Synced 4 minutes ago</small>
      </div>
    </div>
  ),
};
const SLIM: Partial<Record<BlockId, ComponentChildren>> = {
  money: (
    <>
      <div class="plate num">
        <img src="/currency/gold.svg" alt="" />
        91,412,650
      </div>
      <div class="plate num">
        <img src="/currency/doubloons.svg" alt="" />
        12,480
      </div>
      <div class="plate num">
        <img src="/currency/ancient-coins.svg" alt="" />
        1,310
      </div>
    </>
  ),
  rush: (
    <div class="plate">
      <Pair a="Gold Rush" b="38:12" />
    </div>
  ),
  cooking: (
    <div class="plate pan serve">
      <b>Trophy Fish</b>
      <b class="num time">1:04</b>
    </div>
  ),
  watch: (
    <div class="plate">
      <b class="num time">12:47</b>
    </div>
  ),
  hourglass: (
    <div class="plate">
      <b>Hourglass</b>
      <b class="num time">66%</b>
      <span class="num">4 won, 2 lost</span>
    </div>
  ),
};
/** Blocks that leave the one-line overlay empty have nothing here. */
export const sample = (b: BlockId, slim: boolean) => (slim ? SLIM[b] : FULL[b]);
