/** Everything about one commendation. Used beside the list, and in a popup on the Dashboard. */
import { useSignal } from "@preact/signals";
import { useEffect } from "preact/hooks";
import { progressOf } from "../../shared/progress.ts";
import type { ItemDetail } from "../../shared/types.ts";
import { api, items, pinned, state, togglePin } from "../store.ts";
import { CompanyTag, companyColor, day, ItemBar, n, Out } from "./bits.tsx";
import { Icon } from "./icons.tsx";

/** `popup`: opened from elsewhere. `bare`: its name is already the title around it. */
export function Detail({ id, popup, bare }: { id: string; popup?: boolean; bare?: boolean }) {
  const item = useSignal<ItemDetail | null>(null);
  const failed = useSignal("");
  const version = state.value?.itemsVersion;
  useEffect(() => {
    let current = true;
    failed.value = "";
    api<ItemDetail>("GET", `/items/${encodeURIComponent(id)}`)
      .then((v) => current && (item.value = v))
      .catch((e) => current && (failed.value = e.message));
    return () => void (current = false);
  }, [id, version]);
  if (failed.value) return <p class="mut">{failed.value}</p>;
  const i = item.value;
  if (!i) return <p class="mut">Loading</p>;
  const v = progressOf(i);
  const on = pinned(i.id);
  const twin = i.twinId && items.value?.find((x) => x.id === i.twinId);
  return (
    <div class="detail" style={{ "--c": companyColor(i.company) }}>
      <div class="hero">
        {i.image && <img alt="" src={i.image} onError={(e) => i.officialImage && e.currentTarget.src !== i.officialImage && (e.currentTarget.src = i.officialImage)} />}
        <div>
          {!popup && !bare && <h2>{i.name}</h2>}
          <CompanyTag id={i.company} />
          {(i.group || i.arc) && <p class="mut">{[...new Set([i.arc, i.group])].filter(Boolean).join(", ")}</p>}
        </div>
      </div>
      <p>{i.description}</p>
      <p class="score">
        <b class="num">{v.text}</b>
        {v.countable && i.kind === "commendation" && (
          <span class="mut">
            {v.percent}%, {n(i.target - i.value)} to go
          </span>
        )}
        {i.unlockedAt && <span class="mut">{day(i.unlockedAt, true)}</span>}
      </p>
      <ItemBar item={i} />
      {i.steps.length > 1 && (
        <div class="steps">
          {i.steps.map((s) => {
            const done = i.completed || s.grade < i.grade || s.need <= i.value;
            return (
              <>
                <span>Grade {s.grade}</span>
                <span class="num">{n(s.need)}</span>
                <span class={done ? "" : "mut"}>{done ? "Done" : i.known ? `${n(s.need - i.value)} left` : ""}</span>
              </>
            );
          })}
        </div>
      )}
      {i.rewards.length > 0 && (
        <>
          <h3>Rewards</h3>
          {i.rewards.map((r) => (
            <div class="rw">
              {r.image && <img alt="" src={r.image} loading="lazy" />}
              <span>
                {r.link ? (
                  <Out class="link" href={r.link}>
                    {r.name}
                  </Out>
                ) : (
                  r.name
                )}
                <br />
                <span class="mut">{r.type}</span>
              </span>
            </div>
          ))}
        </>
      )}
      <div class="btns foot">
        <button class="btn" aria-pressed={on} onClick={() => togglePin(i)}>
          <Icon name="pin" />
          {on ? "Unpin" : "Pin"}
        </button>
        {popup && (
          <a class="btn" href={`#/commendations/${encodeURIComponent(i.id)}`}>
            Show in commendations
          </a>
        )}
        {i.sotdbUrl && <Out href={i.sotdbUrl}>Open on sotdb.gg</Out>}
        {twin && (
          <a class="btn" href={`#/commendations/${encodeURIComponent(twin.id)}`}>
            {twin.kind === "achievement" ? "Xbox achievement" : "Commendation"}
          </a>
        )}
      </div>
    </div>
  );
}
