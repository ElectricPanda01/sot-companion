import { state, syncDialog } from "../store.ts";
import { Bar, Empty, n, Panel } from "../ui/bits.tsx";

const WHO = { mine: "You", crew: "Whole Crew", ship: "Your Ships" };
export function Pirate() {
  const p = state.value?.profile;
  return (
    <>
      <h1>Pirate</h1>
      {!p ? (
        <Empty>
          <p>Sync Your Pirate to See Milestones and Guilds.</p>
          <button class="btn p" onClick={() => (syncDialog.value = true)}>
            Sync Your Pirate
          </button>
        </Empty>
      ) : (
        <div class="pirate">
          <Panel title="Milestones">
            <div class="miles">
              {p.stats.map((s) => (
                <div>
                  <b class="num">{n(s.value)}</b>
                  <span>{s.label}</span>
                  <small>{WHO[s.scope]}</small>
                </div>
              ))}
            </div>
          </Panel>
          <Panel title="Guilds">
            {p.guilds.length ? (
              p.guilds.map((g) => (
                <div class="guild">
                  <b>{g.name}</b>
                  <span class="num">Level {n(g.level)}</span>
                  <Bar parts={[g.progress]} color="var(--buff)" label={`${Math.floor(g.progress * 100)}% to the Next Level`} />
                </div>
              ))
            ) : (
              <p class="mut">You're Not in a Guild, or the Last Sync Didn't Include Any.</p>
            )}
          </Panel>
        </div>
      )}
    </>
  );
}
