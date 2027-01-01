import { signal, useComputed, useSignal } from "@preact/signals";
import { useEffect, useRef } from "preact/hooks";
import { COMPANIES, companyById } from "../../shared/companies.ts";
import { type Filter, filterItems, groupsOf, inPlace, ofKind, type Place, type Sort, type Status } from "../../shared/filter.ts";
import { progressOf } from "../../shared/progress.ts";
import type { Item, ItemDetail } from "../../shared/types.ts";
import { act, api, go, items, route, saveSettings, settings, state, stored, want } from "../store.ts";
import { About, day, Dialog, Emblem, Empty, ItemBar, n, Out, Seg, Switch } from "../ui/bits.tsx";
import { Icon } from "../ui/icons.tsx";

const place = stored<Place>("ledgerPlace", { company: "", group: "" });
const search = signal("");
const SORTS: { value: Sort; label: string }[] = [
  { value: "closest", label: "Closest First" },
  { value: "furthest", label: "Furthest First" },
  { value: "name", label: "A to Z" },
];
const STATUS: { value: Status; label: string }[] = [
  { value: "open", label: "Unfinished" },
  { value: "done", label: "Finished" },
  { value: "all", label: "All" },
];
const KINDS = [
  { id: "commendation", label: "Commendations", about: "" },
  { id: "achievement", label: "Xbox Achievements", about: "" },
  { id: "legacy", label: "Legacy", about: "Retired, or No Longer Earnable" },
];

const ledger = () => settings.value!.ledger;
const setLedger = (patch: Partial<ReturnType<typeof ledger>>) => saveSettings({ ledger: { ...ledger(), ...patch } });

function Tree({ onPick }: { onPick?: () => void }) {
  const all = items.value ?? [];
  const { kinds } = ledger();
  const here = place.value;
  const pick = (p: Place) => {
    place.value = p;
    onPick?.();
  };
  const count = (p: Place) => {
    const list = all.filter((i) => ofKind(i, kinds) && inPlace(i, p));
    return { done: list.filter((i) => i.completed).length, total: list.length };
  };
  const Row = ({ p, label, emblem, depth = 0 }: { p: Place; label: string; emblem?: string; depth?: number }) => {
    const c = count(p);
    if (!c.total) return null;
    const on = here.company === p.company && here.group === p.group;
    return (
      <button class={`${on ? "on" : ""} ${depth ? `sub d${depth}` : ""}`} aria-current={on || undefined} onClick={() => pick(p)}>
        {!depth && (emblem ? <Emblem id={emblem} /> : <span />)}
        <span>{label}</span>
        <span class={`num mut ${c.done === c.total ? "full" : ""}`}>
          {c.done}/{c.total}
        </span>
      </button>
    );
  };
  return (
    <nav class="tree" aria-label="Companies">
      <Row p={{ company: "", group: "" }} label="Everything" />
      {COMPANIES.map((c) => (
        <>
          <Row p={{ company: c.id, group: "" }} label={c.name} emblem={c.id} />
          {here.company === c.id &&
            groupsOf(all, c.id, kinds).map((g) => (
              <>
                <Row p={{ company: c.id, group: g.name }} label={g.name} depth={1} />
                {(here.group === g.name || g.inside.has(here.group)) && [...g.inside].map((name) => <Row p={{ company: c.id, group: name }} label={name} depth={2} />)}
              </>
            ))}
        </>
      ))}
    </nav>
  );
}

function Row({ i, on }: { i: Item; on: boolean }) {
  return (
    <a class={`row ${on ? "on" : ""}`} href={`#/commendations/${encodeURIComponent(i.id)}`} aria-current={on || undefined}>
      <Emblem id={i.company} />
      <div>
        <b>{i.name}</b>
        {i.kind === "achievement" && <small class="tag">Xbox</small>}
        {i.legacy && <small class="tag">Legacy</small>}
        <About item={i} />
      </div>
      <ItemBar item={i} />
      <span class="n num">{progressOf(i).text}</span>
    </a>
  );
}

const PAGE = 60;
function List({ found, selected }: { found: Item[]; selected: string }) {
  const limit = useSignal(PAGE);
  const end = useRef<HTMLDivElement>(null);
  const key = `${place.value.company}|${place.value.group}|${search.value}|${JSON.stringify(ledger())}`;
  useEffect(() => void (limit.value = PAGE), [key]);
  const more = limit.value < found.length;
  useEffect(() => {
    if (!more) return;
    const seen = new IntersectionObserver((e) => e[0].isIntersecting && (limit.value += PAGE), { rootMargin: "800px" });
    seen.observe(end.current!);
    return () => seen.disconnect();
  }, [more, limit.value]);
  return (
    <>
      {found.slice(0, limit.value).map((i) => (
        <Row key={i.id} i={i} on={i.id === selected} />
      ))}
      {more && <div ref={end} style={{ height: "1px" }} />}
    </>
  );
}

function Detail({ id }: { id: string }) {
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
  const pinned = state.value!.pins.some((p) => p.id === i.id);
  const twin = i.twinId && items.value?.find((x) => x.id === i.twinId);
  return (
    <div class="detail">
      <div class="hero">
        {i.image && <img alt="" src={i.image} onError={(e) => i.officialImage && e.currentTarget.src !== i.officialImage && (e.currentTarget.src = i.officialImage)} />}
        <div>
          <h2>{i.name}</h2>
          <span class="mut">{[companyById(i.company).name, i.arc !== i.group && i.arc, i.group].filter(Boolean).join(", ")}</span>
        </div>
      </div>
      <p>{i.description}</p>
      <p class="score">
        <b class="num">{v.text}</b>
        {v.countable && i.kind === "commendation" && (
          <span class="mut">
            {v.percent}%, {n(i.target - i.value)} to Go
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
                <span class={done ? "" : "mut"}>{done ? "Done" : i.known ? `${n(s.need - i.value)} Left` : ""}</span>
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
        <button class="btn" onClick={() => act(api(pinned ? "DELETE" : "PUT", `/pins/${encodeURIComponent(i.id)}`), pinned ? "Unpinned" : "Pinned to the Dashboard")}>
          <Icon name="pin" />
          {pinned ? "Unpin" : "Pin"}
        </button>
        {i.sotdbUrl && <Out href={i.sotdbUrl}>Open on sotdb.gg</Out>}
        {twin && (
          <a class="btn" href={`#/commendations/${encodeURIComponent(twin.id)}`}>
            {twin.kind === "achievement" ? "Xbox Achievement" : "Commendation"}
          </a>
        )}
      </div>
    </div>
  );
}

const wideQuery = matchMedia("(min-width: 1240px)");
const roomy = signal(wideQuery.matches);
wideQuery.addEventListener("change", (e) => (roomy.value = e.matches));

export function Commendations() {
  want.items();
  const companies = useSignal(false);
  const types = useSignal(false);
  const l = ledger();
  const filter: Filter = { ...place.value, status: l.status, kinds: l.kinds, sort: (SORTS.some((s) => s.value === l.sort) ? l.sort : "closest") as Sort, search: search.value };
  const key = JSON.stringify(filter);
  const wanted = useSignal(filter);
  if (JSON.stringify(wanted.peek()) !== key) wanted.value = filter;
  const found = useComputed(() => filterItems(items.value ?? [], wanted.value));
  // On wide screens the side panel is never empty: it shows the first result until one is picked.
  const selected = route.value.arg || (roomy.value ? (found.value[0]?.id ?? "") : "");
  const where = place.value.group || (place.value.company ? companyById(place.value.company).name : "All Companies");
  const close = () => go("commendations");
  return (
    <>
      <h1>Commendations</h1>
      <div class="led">
        {roomy.value && <Tree />}
        <div>
          <div class="tools">
            <input class="fld" type="search" aria-label="Search Commendations" placeholder="Search Commendations" value={search.value} onInput={(e) => (search.value = e.currentTarget.value)} />
            <Seg label="Status" value={l.status} options={STATUS} onPick={(status) => setLedger({ status })} />
            {!roomy.value && (
              <button class="btn" onClick={() => (companies.value = true)}>
                {where}
              </button>
            )}
            <select class="fld pickone" aria-label="Sort" value={filter.sort} onChange={(e) => setLedger({ sort: e.currentTarget.value })}>
              {SORTS.map((s) => (
                <option value={s.value}>{s.label}</option>
              ))}
            </select>
            <button class="btn" onClick={() => (types.value = true)}>
              <Icon name="filter" />
              Types
            </button>
          </div>
          <p class="mut count" aria-live="polite">
            {items.value ? `${n(found.value.length)} ${STATUS.find((s) => s.value === l.status)!.label === "All" ? "Listed" : STATUS.find((s) => s.value === l.status)!.label}${place.value.company ? ` in ${where}` : ""}` : "Loading"}
          </p>
          {items.value && !found.value.length && (
            <Empty>
              <p>{items.value.length ? "Nothing Matches These Filters." : "No Commendations Yet. Sync Your Pirate, or Wait for the sotdb.gg List to Finish Downloading."}</p>
              {items.value.length > 0 && (
                <button
                  class="btn"
                  onClick={() => {
                    search.value = "";
                    place.value = { company: "", group: "" };
                    void setLedger({ status: "all" });
                  }}
                >
                  Clear Filters
                </button>
              )}
            </Empty>
          )}
          <List found={found.value} selected={selected} />
        </div>
        {roomy.value && <aside class="det">{selected && <Detail id={selected} />}</aside>}
      </div>
      {!roomy.value && route.value.arg && (
        <Dialog title="Commendation" side onClose={close}>
          <Detail id={route.value.arg} />
        </Dialog>
      )}
      {companies.value && (
        <Dialog title="Companies" side onClose={() => (companies.value = false)}>
          <Tree />
          <div class="btns foot">
            <button class="btn p" onClick={() => (companies.value = false)}>
              Show Results
            </button>
          </div>
        </Dialog>
      )}
      {types.value && (
        <Dialog title="Types" onClose={() => (types.value = false)}>
          {KINDS.map((k) => (
            <Switch label={k.label} about={k.about} on={l.kinds.includes(k.id)} onChange={(on) => setLedger({ kinds: on ? [...l.kinds, k.id] : l.kinds.filter((x) => x !== k.id) })} />
          ))}
        </Dialog>
      )}
    </>
  );
}
