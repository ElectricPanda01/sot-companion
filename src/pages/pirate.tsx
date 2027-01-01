import type { Milestone } from "../../shared/types.ts";
import { state, syncDialog } from "../store.ts";
import { Bar, Empty, n, Panel } from "../ui/bits.tsx";
import { GuildCrest } from "../ui/crests.tsx";

const Mile = ({ m }: { m: Milestone }) => (
  <div class="mile" title={`${n(m.left)} more to level ${n(m.level + 1)}`}>
    <span>{m.label}</span>
    <b class="num">{n(m.value)}</b>
    <Bar parts={[m.progress]} color="var(--buff)" label={`${Math.floor(m.progress * 100)}% to the next level`} />
    <small>Level {n(m.level)}</small>
  </div>
);

export function Pirate() {
  const p = state.value?.profile;
  return (
    <>
      <h1>Pirate</h1>
      {!p ? (
        <Empty>
          <p>Sync your pirate to see milestones and guilds.</p>
          <button class="btn p" onClick={() => (syncDialog.value = true)}>
            Sync your pirate
          </button>
        </Empty>
      ) : (
        <div class="pirate">
          <Panel title="Guilds">
            {p.guilds.length ? (
              <div class="guilds">
                {p.guilds.map((g) => (
                  <div class="guild">
                    <GuildCrest g={g} />
                    <div>
                      <h3>{g.name}</h3>
                      {g.motto && <p class="mut">{g.motto}</p>}
                      <p>
                        <b class="num">Level {n(g.level)}</b>
                        <br />
                        <span class="mut">{Math.floor(g.progress * 100)}% to the next level</span>
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p class="mut">You're not in a guild, or the last sync didn't include any.</p>
            )}
          </Panel>
          <h2 class="split">Milestones</h2>
          {p.milestones.length ? (
            <div class="tracks">
              {p.milestones.map((g) => (
                <Panel title={g.title} side={<span class="mut">{g.items.length === 1 ? "1 milestone" : `${g.items.length} milestones`}</span>}>
                  <div class="miles">
                    {g.items.map((m) => (
                      <Mile key={m.id} m={m} />
                    ))}
                  </div>
                </Panel>
              ))}
            </div>
          ) : (
            <p class="mut">The last sync didn't include any milestones.</p>
          )}
        </div>
      )}
    </>
  );
}
