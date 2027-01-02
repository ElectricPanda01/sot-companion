import { signal, useComputed, useSignal } from "@preact/signals";
import { useEffect, useRef } from "preact/hooks";
import { COMPANIES, companyById } from "../../shared/companies.ts";
import { type Filter, filterItems, groupsOf, inPlace, ofKind, type Place, type Sort, type Status } from "../../shared/filter.ts";
import { progressOf } from "../../shared/progress.ts";
import type { Item } from "../../shared/types.ts";
import { go, items, pinned, route, saveSettings, settings, stored, togglePin, want } from "../store.ts";
import { About, CompanyTag, companyColor, Dialog, Emblem, Empty, ItemBar, n, Panel, Seg, Switch } from "../ui/bits.tsx";
import { Detail } from "../ui/detail.tsx";
import { Icon } from "../ui/icons.tsx";

const place = stored<Place>("ledgerPlace", { company: "", group: "" });
const search = signal("");
const SORTS: { value: Sort; label: string }[] = [
  { value: "closest", label: "Closest first" },
  { value: "furthest", label: "Furthest first" },
  { value: "name", label: "A to Z" },
];
const STATUS: { value: Status; label: string }[] = [
  { value: "open", label: "Unfinished" },
  { value: "done", label: "Finished" },
  { value: "all", label: "All" },
];
const KINDS = [
  { id: "commendation", label: "Commendations", about: "" },
  { id: "achievement", label: "Xbox achievements", about: "" },
  { id: "legacy", label: "Legacy", about: "Retired, or no longer earnable" },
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
        {!depth && <Emblem id={emblem ?? "everything"} />}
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
  const v = progressOf(i);
  const pin = pinned(i.id);
  return (
    <div class={`row ${on ? "on" : ""}`} style={{ "--c": companyColor(i.company) }}>
      <div>
        <div class="tl">
        <a class="cover" href={`#/commendations/${encodeURIComponent(i.id)}`} aria-current={on || undefined}>
          {i.name}
        </a>
        {place.value.company !== i.company && <CompanyTag id={i.company} />}
        {i.kind === "achievement" && <small class="tag">Xbox</small>}
        {i.legacy && <small class="tag">Legacy</small>}
        </div>
        <About item={i} />
      </div>
      <div class="prog">
        <ItemBar item={i} />
        <span class="num">{v.text}</span>
        {v.countable && i.kind === "commendation" && <span class="mut">{v.percent}%</span>}
      </div>
      <button class={`ib pinbtn ${pin ? "on" : ""}`} aria-label={`${pin ? "Unpin" : "Pin"} ${i.name}`} title={pin ? "Unpin from the Dashboard" : "Pin to the Dashboard"} aria-pressed={pin} onClick={() => togglePin(i)}>
        <Icon name="pin" />
      </button>
    </div>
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
  const count = items.value ? `${n(found.value.length)} ${l.status === "all" ? "listed" : STATUS.find((s) => s.value === l.status)!.label.toLowerCase()}` : "Loading";
  const close = () => go("commendations");
  return (
    <>
      <h1>Commendations</h1>
      <div class="led">
        {roomy.value && (
          <Panel title="Companies" class="flush treepane">
            <Tree />
          </Panel>
        )}
        <Panel title={where} class="flush listpane" side={<span class="mut" aria-live="polite">{count}</span>}>
          <div class="tools">
            <input class="fld" type="search" aria-label="Search commendations" placeholder="Search commendations" value={search.value} onInput={(e) => (search.value = e.currentTarget.value)} />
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
          {items.value && !found.value.length && (
            <Empty>
              <p>{items.value.length ? "Nothing matches these filters." : "No commendations yet. Sync your pirate, or wait for the sotdb.gg list to finish downloading."}</p>
              {items.value.length > 0 && (
                <button
                  class="btn"
                  onClick={() => {
                    search.value = "";
                    place.value = { company: "", group: "" };
                    void setLedger({ status: "all" });
                  }}
                >
                  Clear filters
                </button>
              )}
            </Empty>
          )}
          <List found={found.value} selected={selected} />
        </Panel>
        {roomy.value && selected && (
          <Panel title={items.value?.find((i) => i.id === selected)?.name ?? "Commendation"} class="det">
            <Detail id={selected} bare />
          </Panel>
        )}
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
              Show results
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
