"use client";
import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import TrainArt from "./TrainArt";
import pkg from "../package.json";
import {
  CARRIERS, Leg, Trip, emptyLeg, uid, ms, effDep, effArr, hm, dayOf, dur, tripTitle, tripStart, tripEnd,
  until, useTrips, toIcs, shareText,
} from "@/lib/store";

const STATIONS = ["Warszawa Centralna", "Warszawa Wschodnia", "Warszawa Zachodnia", "Katowice", "Kraków Główny", "Gdańsk Główny", "Gdynia Główna",
  "Wrocław Główny", "Poznań Główny", "Łódź Fabryczna", "Rybnik", "Gliwice", "Tychy", "Zabrze", "Sosnowiec Główny", "Częstochowa", "Bielsko-Biała Główna",
  "Opole Główne", "Lublin Główny", "Szczecin Główny", "Bydgoszcz Główna", "Rzeszów Główny", "Białystok", "Kielce", "Toruń Główny", "Olsztyn Główny", "Zakopane"];

const hashOf = () => (typeof location === "undefined" ? "" : location.hash.slice(1));
function useHash() {
  const [h, setH] = useState("");
  useEffect(() => { const f = () => setH(hashOf()); f(); addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []);
  return h;
}

const DK = "myticket.draft";
type Stored = { mode: "new" | "edit"; trip: Trip };
const mkBlank = (): Trip => ({ id: uid(), legs: [emptyLeg()], notes: "", files: [] });

async function compress(f: File): Promise<string> {
  const bmp = await createImageBitmap(f, { imageOrientation: "from-image" });
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.82);
}

function Qr({ text }: { text: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => { QRCode.toDataURL(text, { margin: 1, width: 360 }).then(setSrc).catch(() => setSrc("")); }, [text]);
  return src ? <img className="qr" src={src} width={180} height={180} alt={`Kod QR biletu ${text}`} /> : null;
}

function download(name: string, mime: string, body: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([body], { type: mime }));
  a.download = name; a.click();
}

function Transfer({ a, b }: { a: Leg; b: Leg }) {
  const gap = Math.round((effDep(b) - effArr(a)) / 60000);
  const lvl = gap < 5 ? "bad" : gap < 10 ? "tight" : "";
  const msg = gap < 0 ? "nie zdążysz" : gap < 5 ? "bardzo ryzykowna" : gap < 10 ? "krótka" : "";
  return (
    <p className={`transfer ${lvl}`}>
      <span aria-hidden="true">⇄</span>
      <span><b>Przesiadka {a.to}: {gap}&nbsp;min</b>{msg && <b className="wtag"> · {msg}</b>}
        {(a.platform || b.platform) && <> · peron {a.platform || "?"} → {b.platform || "?"}</>}</span>
    </p>
  );
}

function LegCard({ leg, now, onDelay, h = "h2" }: { leg: Leg; now: number; onDelay: (d: number) => void; h?: "h2" | "h3" }) {
  const [open, setOpen] = useState(false);
  const H = h;
  const d = effDep(leg), a = effArr(leg);
  const going = now >= d && now < a, done = now >= a;
  const pct = going ? Math.round(Math.min(100, ((now - d) / (a - d)) * 100)) : 0;
  const facts = [["Peron", leg.platform], ["Tor", leg.track], ["Wagon", leg.coach], ["Miejsce", leg.seat]].filter(([, v]) => v);
  return (
    <article className={`tkt leg${done ? " done" : ""}`} style={{ "--c": CARRIERS[leg.carrier] ?? CARRIERS.Inny } as React.CSSProperties}>
      <div className="legHead">
        <span className="carrier">{leg.carrier}</span>
        <H className="trainName">{leg.train || "Pociąg"}</H>
        <span className={`badge ${leg.delay && !done ? "late" : "ok"}`}>{done ? "zakończony" : going ? "w drodze" : leg.delay ? `+${leg.delay}\u00A0min` : until(d, now)}</span>
      </div>
      <div className="route">
        <div className="stop"><time dateTime={new Date(d).toISOString()}>{hm(d)}</time><span>{leg.from}</span></div>
        <span className="mid">{dur(Math.round((a - d) / 60000))}</span>
        <div className="stop right"><time dateTime={new Date(a).toISOString()}>{hm(a)}</time><span>{leg.to}</span></div>
      </div>
      {going && <div className="bar" role="progressbar" aria-label="Postęp przejazdu" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}><i style={{ width: `${pct}%` }} /></div>}
      <div className="tear" aria-hidden="true" />
      {facts.length > 0 && (
        <dl className="facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      )}
      <div className="legActions">
        {leg.ticket && <button type="button" className="sm primary" aria-expanded={open} aria-controls={`t-${leg.id}`} onClick={() => setOpen(!open)}>{open ? "Ukryj bilet" : "Pokaż bilet"}</button>}
        {!done && (
          <div className="delay" role="group" aria-label="Opóźnienie pociągu">
            <button type="button" className="sm" aria-label="Zmniejsz opóźnienie o 5 minut" disabled={!leg.delay} onClick={() => onDelay(-5)}>−5</button>
            <output aria-live="polite">{leg.delay}&nbsp;min</output>
            <button type="button" className="sm" aria-label="Zwiększ opóźnienie o 5 minut" onClick={() => onDelay(5)}>+5</button>
            <button type="button" className="sm" aria-label="Zwiększ opóźnienie o 15 minut" onClick={() => onDelay(15)}>+15</button>
          </div>
        )}
      </div>
      {open && <div className="ticket" id={`t-${leg.id}`}><Qr text={leg.ticket} /><p>{leg.ticket}</p></div>}
    </article>
  );
}

/* Long-press helper: tap keeps its normal action, a ~450 ms hold fires `cb` instead. */
function useHold(cb: () => void) {
  const t = useRef<ReturnType<typeof setTimeout>>(undefined);
  const fired = useRef(false);
  const start = useRef<[number, number]>([0, 0]);
  const clear = () => clearTimeout(t.current);
  return {
    onPointerDown: (e: React.PointerEvent) => {
      fired.current = false; start.current = [e.clientX, e.clientY]; clear();
      t.current = setTimeout(() => { fired.current = true; navigator.vibrate?.(12); cb(); }, 450);
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (Math.hypot(e.clientX - start.current[0], e.clientY - start.current[1]) > 10) clear();
    },
    onPointerUp: clear, onPointerCancel: clear, onPointerLeave: clear,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onClickCapture: (e: React.MouseEvent) => { if (fired.current) { e.preventDefault(); e.stopPropagation(); fired.current = false; } },
  };
}

function activeLeg(t: Trip, now: number) { return Math.max(0, t.legs.findIndex((l) => effArr(l) > now)); }

function Hero({ t, now, onMore }: { t: Trip; now: number; onMore: () => void }) {
  const i = activeLeg(t, now), l = t.legs[i];
  const d = effDep(l), a = effArr(l);
  const going = now >= d;
  const hold = useHold(onMore);
  const facts = [["peron", l.platform], ["wagon", l.coach], ["miejsce", l.seat]].filter(([, v]) => v);
  return (
    <section className="tkt hero2" aria-labelledby="nx" style={{ "--c": CARRIERS[l.carrier] ?? CARRIERS.Inny } as React.CSSProperties}>
      <a className="heroLink" href={`#/t/${t.id}`} {...hold}>
        <div className="heroTop">
          <div>
            <span className="tmeta">{going ? "W drodze" : "Najbliższa podróż"}</span>
            <p className="when">{going ? `do ${hm(a)}` : until(d, now)}{l.delay > 0 && <b className="late"> · +{l.delay}&nbsp;min</b>}</p>
          </div>
          <TrainArt carrier={l.carrier} />
        </div>
        <h1 id="nx" className="sr">{tripTitle(t)}</h1>
        <div className="route">
          <div className="stop"><time dateTime={new Date(d).toISOString()}>{hm(d)}</time><span>{l.from}</span></div>
          <span className="mid" aria-hidden="true">→</span>
          <div className="stop right"><time dateTime={new Date(a).toISOString()}>{hm(a)}</time><span>{l.to}</span></div>
        </div>
        <div className="tear" aria-hidden="true" />
        <p className="stubLine">
          <span className="carrier">{l.carrier}</span>
          {l.train && <span className="stubTrain">{l.train}</span>}
          {facts.length > 0 ? <span className="stubFacts">{facts.map(([k, v]) => <span key={k}>{k} <b>{v}</b></span>)}</span> : <span className="hint">przytrzymaj po szczegóły</span>}
        </p>
      </a>
      <button type="button" className="dots" aria-label="Szczegóły i opóźnienie" onClick={onMore}><span aria-hidden="true">•••</span></button>
    </section>
  );
}

function Sheet({ t, now, onDelay, onClose }: { t: Trip; now: number; onDelay: (i: number, d: number) => void; onClose: () => void }) {
  const i = activeLeg(t, now);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    addEventListener("keydown", k);
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { removeEventListener("keydown", k); document.body.style.overflow = prev; };
  }, []);
  return (
    <div className="scrim" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={tripTitle(t)} tabIndex={-1} ref={ref} onClick={(e) => e.stopPropagation()}>
        <span className="grab" aria-hidden="true" />
        <p className="sheetTitle">{tripTitle(t)}<span className="tmeta"> · {dayOf(tripStart(t))}</span></p>
        <LegCard h="h2" leg={t.legs[i]} now={now} onDelay={(d) => onDelay(i, d)} />
        {t.legs[i + 1] && <Transfer a={t.legs[i]} b={t.legs[i + 1]} />}
        <div className="sheetBtns">
          <a className="btn" href={`#/t/${t.id}`} onClick={onClose}>{t.legs.length > 1 ? `Cała podróż (${t.legs.length} pociągi)` : "Otwórz podróż"}</a>
          <button type="button" className="btn" onClick={onClose}>Zamknij</button>
        </div>
      </div>
    </div>
  );
}

const setDelay = (t: Trip, i: number, d: number): Trip => ({ ...t, legs: t.legs.map((l, j) => (j === i ? { ...l, delay: Math.max(0, l.delay + d) } : l)) });
const summary = (t: Trip) => `${hm(tripStart(t))}–${hm(tripEnd(t))} · ${dur(Math.round((tripEnd(t) - tripStart(t)) / 60000))} · ${t.legs.length > 1 ? `przesiadki: ${t.legs.length - 1}` : "bez przesiadek"}`;

function TripPage({ trip, now, update, onDelete, onDup, onReturn }: {
  trip: Trip; now: number; update: (t: Trip) => void; onDelete: () => void; onDup: (date: string) => void; onReturn: () => void;
}) {
  const [dup, setDup] = useState(false);
  const [date, setDate] = useState(new Date(now + 864e5).toISOString().slice(0, 10));
  const share = async () => {
    const text = shareText(trip);
    if (navigator.share) { try { await navigator.share({ title: tripTitle(trip), text }); return; } catch {} }
    await navigator.clipboard?.writeText(text);
  };
  return (
    <>
      <a className="back" href="#/">← Podróże</a>
      <header className="hero tripHead">
        <div>
          <h1>{tripTitle(trip)}</h1>
          <p className="sum">{dayOf(tripStart(trip))} · {summary(trip)}</p>
        </div>
        <TrainArt carrier={trip.legs[0].carrier} />
      </header>
      <div className="timeline">
        {trip.legs.map((l, i) => (
          <div key={l.id}>
            <LegCard leg={l} now={now} onDelay={(d) => update(setDelay(trip, i, d))} />
            {trip.legs[i + 1] && <Transfer a={l} b={trip.legs[i + 1]} />}
          </div>
        ))}
      </div>
      <details className="panel" open={!!trip.notes}>
        <summary>Notatki</summary>
        <label className="sr" htmlFor="notes">Notatki do podróży</label>
        <textarea id="notes" name="notes" autoComplete="off" value={trip.notes} placeholder="Np. kod do szafki, telefon do odbierającego…" onChange={(e) => update({ ...trip, notes: e.target.value })} />
      </details>
      {trip.files.length > 0 && (
        <details className="panel">
          <summary>Załączone bilety ({trip.files.length})</summary>
          {trip.files.map((f, i) => f.type.startsWith("image/")
            ? <img key={i} className="att" src={f.data} width={390} height={520} loading="lazy" decoding="async" alt={`Bilet: ${f.name}`} />
            : <a key={i} className="btn" href={f.data} download={f.name}>Otwórz {f.name}</a>)}
        </details>
      )}
      <div className="actions">
        <a className="btn" href={`#/edit/${trip.id}`}>Edytuj</a>
        <button type="button" className="btn" onClick={() => download("podroz.ics", "text/calendar", toIcs(trip))}>Do kalendarza</button>
        <button type="button" className="btn" onClick={share}>Udostępnij</button>
        <button type="button" className="btn" onClick={onReturn}>Trasa powrotna</button>
        <button type="button" className="btn" aria-expanded={dup} onClick={() => setDup(!dup)}>Duplikuj</button>
        <a className="btn" href="https://portalpasazera.pl/" target="_blank" rel="noreferrer">Portal Pasażera</a>
      </div>
      {dup && (
        <div className="dupRow">
          <label htmlFor="dupd">Na dzień</label>
          <input id="dupd" name="dupdate" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          <button type="button" className="sm primary" disabled={!date} onClick={() => onDup(date)}>Kopiuj</button>
        </div>
      )}
      <button type="button" className="link danger" onClick={onDelete}>Usuń podróż</button>
    </>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="fld"><span>{label}</span>{children}</label>;
}

function Form({ initial, isNew, used, restored, onSave, onDraft, onCancel, onReset }: {
  initial: Trip; isNew: boolean; used: string[]; restored: boolean;
  onSave: (t: Trip) => void; onDraft: (t: Trip) => void; onCancel: () => void; onReset: () => void;
}) {
  const [wasRestored] = useState(restored);
  const [t, setT] = useState<Trip>(initial);
  const [err, setErr] = useState("");
  const firstRun = useRef(true);
  useEffect(() => {
    if (firstRun.current) { firstRun.current = false; return; }
    const id = setTimeout(() => onDraft(t), 300);
    return () => clearTimeout(id);
  }, [t]);
  const set = (i: number, k: keyof Leg, v: string) =>
    setT((p) => ({ ...p, legs: p.legs.map((l, j) => (j === i ? { ...l, [k]: v, ...(k === "dep" && !l.arr ? { arr: v } : {}) } : l)) }));
  const addLeg = () => setT((p) => { const pr = p.legs[p.legs.length - 1]; return { ...p, legs: [...p.legs, { ...emptyLeg(pr), dep: pr.arr, arr: pr.arr }] }; });
  const onFiles = async (el: HTMLInputElement) => {
    const files = Array.from(el.files ?? []); el.value = "";
    for (const f of files) {
      try {
        let data: string, name = f.name, type = f.type;
        if (f.type.startsWith("image/")) { data = await compress(f); type = "image/jpeg"; name = name.replace(/\.\w+$/, "") + ".jpg"; }
        else if (f.size > 1.5e6) { setErr(`${f.name} jest za duży (PDF max 1,5\u00A0MB).`); continue; }
        else data = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(f); });
        setT((p) => ({ ...p, files: [...p.files, { name, type, data }] })); setErr("");
      } catch { setErr(`Nie udało się wczytać pliku ${f.name}.`); }
    }
  };
  const fail = (msg: string, field: string) => { setErr(msg); setTimeout(() => (document.querySelector(`[name="${field}"]`) as HTMLElement | null)?.focus(), 60); };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    for (const [i, l] of t.legs.entries()) {
      const n = `Odcinek ${i + 1}: `;
      if (!l.from.trim()) return fail(n + "podaj stację początkową.", `from-${i}`);
      if (!l.to.trim()) return fail(n + "podaj stację docelową.", `to-${i}`);
      if (!l.dep) return fail(n + "podaj godzinę odjazdu.", `dep-${i}`);
      if (!l.arr) return fail(n + "podaj godzinę przyjazdu.", `arr-${i}`);
      if (ms(l.arr) <= ms(l.dep)) return fail(n + "przyjazd musi być po odjeździe.", `arr-${i}`);
      if (i > 0 && ms(l.dep) < ms(t.legs[i - 1].arr)) return fail(n + "odjeżdża przed przyjazdem poprzedniego pociągu.", `dep-${i}`);
    }
    onSave({ ...t, legs: t.legs.map((l) => ({ ...l, from: l.from.trim(), to: l.to.trim() })) });
  };
  const more = !isNew || initial.legs.some((l) => l.platform || l.ticket);
  return (
    <form onSubmit={submit} noValidate>
      <a className="back" href={isNew ? "#/" : `#/t/${t.id}`} onClick={onCancel}>← Anuluj</a>
      <h1 className="formTitle">{isNew ? "Nowa podróż" : "Edytuj podróż"}</h1>
      {wasRestored && <p className="note" role="status">Przywrócono niezapisany formularz. <button type="button" className="link" onClick={onReset}>Zacznij od nowa</button></p>}
      <datalist id="stations">{used.map((s) => <option key={s} value={s} />)}</datalist>
      {t.legs.map((l, i) => (
        <fieldset className="panel" key={l.id}>
          <legend>{i === 0 ? "Pociąg" : `Przesiadka ${i} → pociąg`}</legend>
          {t.legs.length > 1 && <button type="button" className="link rm" onClick={() => setT({ ...t, legs: t.legs.filter((_, j) => j !== i) })}>Usuń odcinek {i + 1}</button>}
          <div className="grid2">
            <Field label="Przewoźnik">
              <select name={`carrier-${i}`} autoComplete="off" value={l.carrier} onChange={(e) => set(i, "carrier", e.target.value)}>
                {Object.keys(CARRIERS).map((c) => <option key={c}>{c}</option>)}
              </select>
            </Field>
            <Field label="Numer pociągu"><input name={`train-${i}`} autoComplete="off" value={l.train} placeholder="IC 5103…" onChange={(e) => set(i, "train", e.target.value)} /></Field>
            <Field label="Z stacji"><input name={`from-${i}`} list="stations" autoComplete="off" value={l.from} placeholder="Warszawa Centralna…" onChange={(e) => set(i, "from", e.target.value)} /></Field>
            <Field label="Do stacji"><input name={`to-${i}`} list="stations" autoComplete="off" value={l.to} placeholder="Katowice…" onChange={(e) => set(i, "to", e.target.value)} /></Field>
            <Field label="Odjazd"><input type="datetime-local" name={`dep-${i}`} autoComplete="off" value={l.dep} onChange={(e) => set(i, "dep", e.target.value)} /></Field>
            <Field label="Przyjazd"><input type="datetime-local" name={`arr-${i}`} autoComplete="off" value={l.arr} onChange={(e) => set(i, "arr", e.target.value)} /></Field>
          </div>
          <details className="more" open={more || undefined}>
            <summary>Peron, wagon, miejsce, bilet</summary>
            <div className="grid2">
              <Field label="Peron"><input name={`platform-${i}`} autoComplete="off" value={l.platform} onChange={(e) => set(i, "platform", e.target.value)} /></Field>
              <Field label="Tor"><input name={`track-${i}`} autoComplete="off" value={l.track} onChange={(e) => set(i, "track", e.target.value)} /></Field>
              <Field label="Wagon"><input name={`coach-${i}`} autoComplete="off" value={l.coach} onChange={(e) => set(i, "coach", e.target.value)} /></Field>
              <Field label="Miejsce"><input name={`seat-${i}`} autoComplete="off" value={l.seat} onChange={(e) => set(i, "seat", e.target.value)} /></Field>
            </div>
            <Field label="Kod biletu (zrobię z niego QR)"><input name={`ticket-${i}`} autoComplete="off" spellCheck={false} autoCapitalize="none" value={l.ticket} onChange={(e) => set(i, "ticket", e.target.value)} /></Field>
          </details>
        </fieldset>
      ))}
      <button type="button" className="btn wide" onClick={addLeg}>+ Dodaj przesiadkę</button>
      <details className="panel" open={t.files.length > 0 || undefined}>
        <summary>Oryginalny bilet (zdjęcie lub PDF)</summary>
        <label className="sr" htmlFor="files">Dodaj plik biletu</label>
        <input id="files" name="files" type="file" accept="image/*,application/pdf" multiple onChange={(e) => onFiles(e.target)} />
        {t.files.map((f, i) => (
          <p className="file" key={i}>{f.name} <button type="button" className="link" onClick={() => setT({ ...t, files: t.files.filter((_, j) => j !== i) })}>usuń</button></p>
        ))}
      </details>
      <p className="err" role="alert">{err}</p>
      <button type="submit" className="show save">Zapisz podróż</button>
    </form>
  );
}

function Row({ t, now, onMore }: { t: Trip; now: number; onMore: () => void }) {
  const hold = useHold(onMore);
  const c = CARRIERS[t.legs[0].carrier] ?? CARRIERS.Inny;
  return (
    <a className="tkt row" href={`#/t/${t.id}`} style={{ "--c": c } as React.CSSProperties} {...hold}>
      <span className="rowMain"><strong>{tripTitle(t)}</strong><span className="tmeta">{dayOf(tripStart(t))} · {hm(tripStart(t))}–{hm(tripEnd(t))}</span></span>
      <span className="rowSide">
        <b className="carrier">{t.legs.map((l) => l.carrier).join("+")}</b>
        {tripEnd(t) > now && <span className="tmeta">{now >= tripStart(t) ? "w drodze" : until(tripStart(t), now)}</span>}
      </span>
    </a>
  );
}

const cleanImport = (d: unknown): Trip[] | null => {
  if (!Array.isArray(d)) return null;
  const out: Trip[] = [];
  for (const t of d as Trip[]) {
    if (!t || typeof t.id !== "string" || !Array.isArray(t.legs) || !t.legs.length) return null;
    const legs = t.legs.map((l) => ({ ...emptyLeg(), ...l, delay: Number(l.delay) || 0 }));
    if (legs.some((l) => !l.from || !l.to || isNaN(ms(l.dep)) || isNaN(ms(l.arr)))) return null;
    out.push({ id: t.id, legs, notes: t.notes ?? "", files: Array.isArray(t.files) ? t.files : [] });
  }
  return out;
};

export default function App() {
  const { trips, setTrips, ready } = useTrips();
  const hash = useHash();
  const [now, setNow] = useState(Date.now());
  const [draft, setDraft] = useState<Trip | null>(null);
  const [blank, setBlank] = useState<Trip>(mkBlank);
  const [stored, setStored] = useState<Stored | null>(null);
  const [formKey, setFormKey] = useState(0);
  const [undo, setUndo] = useState<Trip | null>(null);
  const [sheet, setSheet] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const first = useRef(true);

  useEffect(() => {
    try { const d = localStorage.getItem(DK); if (d) setStored(JSON.parse(d)); } catch {}
    const tick = () => setNow(Date.now());
    const id = setInterval(tick, 30000);
    document.addEventListener("visibilitychange", tick);
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    return () => { clearInterval(id); document.removeEventListener("visibilitychange", tick); };
  }, []);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setSheet(null); scrollTo(0, 0); document.getElementById("main")?.focus({ preventScroll: true });
  }, [hash]);

  const go = (p: string) => { location.hash = p; };
  const save = (t: Trip) => setTrips((p) => (p.some((x) => x.id === t.id) ? p.map((x) => (x.id === t.id ? t : x)) : [...p, t]));
  const sorted = [...trips].sort((a, b) => tripStart(a) - tripStart(b));
  const upcoming = sorted.filter((t) => tripEnd(t) > now), past = sorted.filter((t) => tripEnd(t) <= now).reverse();
  const used = Array.from(new Set([...trips.flatMap((t) => t.legs.flatMap((l) => [l.from, l.to])), ...STATIONS]));
  const [, route, id] = hash.split("/");
  const cur = trips.find((t) => t.id === id);

  const clearDraft = () => {
    try { localStorage.removeItem(DK); } catch {}
    setStored(null); setDraft(null); setBlank(mkBlank()); setFormKey((k) => k + 1);
  };
  const writeDraft = (mode: "new" | "edit", trip: Trip) => {
    const v: Stored = { mode, trip };
    try { localStorage.setItem(DK, JSON.stringify(v)); }
    catch { try { localStorage.setItem(DK, JSON.stringify({ mode, trip: { ...trip, files: [] } })); } catch {} }
    setStored(v);
  };
  const startDraft = (t: Trip) => { clearDraft(); setDraft(t); go("/new"); };

  const remove = (t: Trip) => {
    setTrips((p) => p.filter((x) => x.id !== t.id)); setUndo(t); go("/");
    clearTimeout(timer.current); timer.current = setTimeout(() => setUndo(null), 7000);
  };
  const restore = () => { if (undo) save(undo); setUndo(null); };
  const dup = (t: Trip, v: string) => {
    const base = Date.parse(t.legs[0].dep.slice(0, 10) + "T00:00:00Z"), dd = Math.round((Date.parse(v + "T00:00:00Z") - base) / 864e5);
    const sh = (s: string) => { const d = new Date(s.slice(0, 10) + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + dd); return d.toISOString().slice(0, 10) + s.slice(10); };
    startDraft({ ...t, id: uid(), files: [], legs: t.legs.map((l) => ({ ...l, id: uid(), delay: 0, ticket: "", dep: sh(l.dep), arr: sh(l.arr) })) });
  };
  const back = (t: Trip) =>
    startDraft({ id: uid(), notes: "", files: [], legs: [...t.legs].reverse().map((l) => ({ ...emptyLeg(), carrier: l.carrier, from: l.to, to: l.from })) });
  const backup = () => download("myticket-kopia.json", "application/json", JSON.stringify(trips));
  const restoreFile = (f?: File) => f?.text().then((s) => {
    try { const d = cleanImport(JSON.parse(s)); if (d) setTrips(d); else alert("Plik nie wygląda na kopię MyTicket."); } catch { alert("Nieprawidłowy plik."); }
  });

  let body: React.ReactNode = null;
  if (ready) {
    if (route === "new" || (route === "edit" && cur)) {
      let initial: Trip, restored = false;
      if (route === "edit") {
        if (stored?.mode === "edit" && stored.trip.id === cur!.id) { initial = stored.trip; restored = true; } else initial = cur!;
      } else if (draft) initial = draft;
      else if (stored?.mode === "new") { initial = stored.trip; restored = true; }
      else initial = blank;
      body = <Form key={`${initial.id}-${formKey}`} initial={initial} isNew={route === "new"} used={used} restored={restored}
        onDraft={(t) => writeDraft(route === "edit" ? "edit" : "new", t)} onCancel={clearDraft} onReset={clearDraft}
        onSave={(t) => { save(t); clearDraft(); go(`/t/${t.id}`); }} />;
    } else if (route === "t" && cur) {
      body = <TripPage trip={cur} now={now} update={save} onDelete={() => remove(cur)} onDup={(v) => dup(cur, v)} onReturn={() => back(cur)} />;
    } else if (!upcoming.length && !past.length) {
      body = (
        <section className="hero">
          <h1>Dodaj pierwszą podróż</h1>
          <p className="sum">Wpisz pociągi, przesiadki i kod biletu. Dane zostają na tym telefonie.</p>
          <a className="show" href="#/new">+ Dodaj podróż</a>
        </section>
      );
    } else {
      const nx = upcoming[0];
      body = (
        <>
          {nx && <Hero t={nx} now={now} onMore={() => setSheet(nx.id)} />}
          {upcoming.length > 1 && <section><h2 className="sec">Kolejne</h2>{upcoming.slice(1).map((t) => <Row key={t.id} t={t} now={now} onMore={() => setSheet(t.id)} />)}</section>}
          {past.length > 0 && <details className="panel"><summary>Zakończone ({past.length})</summary>{past.map((t) => <Row key={t.id} t={t} now={now} onMore={() => setSheet(t.id)} />)}</details>}
          <details className="foot">
            <summary>MyTicket v{pkg.version.replace(/\.0$/, "")}</summary>
            <div className="backup">
              <button type="button" className="link" onClick={backup}>Kopia zapasowa</button>
              <label className="link">Wczytaj kopię<input type="file" name="restore" accept="application/json" hidden onChange={(e) => restoreFile(e.target.files?.[0])} /></label>
            </div>
          </details>
        </>
      );
    }
  }
  const sheetTrip = sheet ? trips.find((t) => t.id === sheet) : undefined;
  return (
    <>
      <a className="skip" href="#main">Przejdź do treści</a>
      <header className="top">
        <a className="logo" href="#/">MyTicket</a>
        {route !== "new" && route !== "edit" && <a className="sm primary" href="#/new">+ Dodaj</a>}
      </header>
      <main className="app" id="main" tabIndex={-1}>{body}</main>
      {sheetTrip && <Sheet t={sheetTrip} now={now} onDelay={(i, d) => save(setDelay(sheetTrip, i, d))} onClose={() => setSheet(null)} />}
      <div className="toast" role="status" aria-live="polite">
        {undo && <><span>Usunięto podróż.</span><button type="button" onClick={restore}>Cofnij</button></>}
      </div>
    </>
  );
}
