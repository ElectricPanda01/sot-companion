import { CHECKED, EMISSARY_SOURCE, FAST_TRAVEL, FOODS, FOODS_SOURCE, GOLD_RUSH, LINKS } from "../../shared/facts.ts";
import { ledgerReset, stopwatchText, ZONES } from "../../shared/time.ts";
import { now, saveSettings, settings, state } from "../store.ts";
import { day, Out, Panel } from "../ui/bits.tsx";
import { GoldRushLine, Grades, Loadout } from "../ui/flyouts.tsx";

const Source = ({ href }: { href: string }) => (
  <p class="source">
    <Out class="link" href={href}>
      Sea of Thieves Wiki
    </Out>
    , checked {day(`${CHECKED}T12:00`)}
  </p>
);

/** With TZ set on the server there is nothing to pick. */
export const ZonePicker = () =>
  state.value!.zone ? (
    <span class="mut" title="Set with TZ on the server">
      {state.value!.zone.replace(/_/g, " ")}
    </span>
  ) : (
    <select class="fld pickone" aria-label="Gold Rush time zone" value={settings.value!.goldRushZone} onChange={(e) => saveSettings({ goldRushZone: e.currentTarget.value })}>
      {ZONES.map((z) => (
        <option value={z.value}>{z.label}</option>
      ))}
    </select>
  );

export function Handbook() {
  return (
    <>
      <h1>Handbook</h1>
      <div class="book">
        <Panel title="Tall Tale Fast Travel">
          <p class="mut">Vote on a Tall Tale at your ship's quest table and choose Dive to Location. Your ship surfaces near where the tale starts.</p>
          <table>
            <thead>
              <tr>
                <th>Region</th>
                <th>Tall Tale</th>
                <th>You surface near</th>
              </tr>
            </thead>
            <tbody>
              {FAST_TRAVEL.map((f) => (
                <tr>
                  <td>{f.region}</td>
                  <td>{f.tale}</td>
                  <td>{f.to}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
        <Panel title="Cooking Times">
          <table>
            <thead>
              <tr>
                <th>Food</th>
                <th class="r">Cooked</th>
                <th class="r">Burnt</th>
              </tr>
            </thead>
            <tbody>
              {FOODS.map((f) => (
                <tr>
                  <td>{f.name}</td>
                  <td class="r num">{f.cooked === null ? "Never" : stopwatchText(f.cooked)}</td>
                  <td class="r num">{stopwatchText(f.burnt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Source href={FOODS_SOURCE} />
        </Panel>
        <Panel title="Gold Rush" side={<ZonePicker />}>
          <GoldRushLine />
          <Source href={GOLD_RUSH.source} />
        </Panel>
        <Panel title="Emissary Value">
          <Grades />
          <p class="mut">
            Ledgers close <b class="chip">{ledgerReset(new Date(now.value)).when}</b>. Your place in a company's ledger when the month ends decides the reward.
          </p>
          <Source href={EMISSARY_SOURCE} />
        </Panel>
        <Panel title="Random Weapons">
          <Loadout />
        </Panel>
        <Panel title="Links">
          <ul class="lst tall">
            {LINKS.map((l) => (
              <li>
                <span>
                  <Out class="link" href={l.url}>
                    {l.name}
                  </Out>
                  <br />
                  <span class="mut">{l.about}</span>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}
