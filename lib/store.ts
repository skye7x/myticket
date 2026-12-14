"use client";
import { useEffect, useRef, useState } from "react";

export const CARRIERS: Record<string, string> = {
  IC: "#18305f", "KŚ": "#1f7a4d", PR: "#b8420f", KM: "#b3202e", SKM: "#0a6ebd", WKD: "#6b3fa0", Inny: "#4b5563",
};
export type FileAtt = { name: string; type: string; data: string };
export type Leg = {
  id: string; carrier: string; train: string; from: string; to: string; dep: string; arr: string;
  platform: string; track: string; coach: string; seat: string; ticket: string; delay: number;
};
export type Trip = { id: string; legs: Leg[]; notes: string; files: FileAtt[] };

export const uid = () => Math.random().toString(36).slice(2, 10);
export const emptyLeg = (p?: Leg): Leg => ({
  id: uid(), carrier: p?.carrier ?? "IC", train: "", from: p?.to ?? "", to: "", dep: "", arr: "",
  platform: "", track: "", coach: "", seat: "", ticket: "", delay: 0,
});
export const ms = (s: string) => new Date(s).getTime();
export const effDep = (l: Leg) => ms(l.dep) + l.delay * 60000;
export const effArr = (l: Leg) => ms(l.arr) + l.delay * 60000;
export const hm = (t: number) => new Date(t).toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" });
export const dayOf = (t: number) => new Date(t).toLocaleDateString("pl-PL", { weekday: "long", day: "numeric", month: "long" });
export const dur = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60}\u00A0min` : ""}` : `${m}\u00A0min`);
export const tripTitle = (t: Trip) => `${t.legs[0].from} → ${t.legs[t.legs.length - 1].to}`;
export const tripStart = (t: Trip) => effDep(t.legs[0]);
export const tripEnd = (t: Trip) => effArr(t.legs[t.legs.length - 1]);

export function until(t: number, now: number) {
  const m = Math.round((t - now) / 60000);
  if (m <= 0) return "teraz";
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  return d > 0 ? `za ${d}\u00A0d ${h}\u00A0h` : h > 0 ? `za ${h} h ${m % 60}\u00A0min` : `za ${m}\u00A0min`;
}

const KEY = "myticket.v1";
export function useTrips() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [ready, setReady] = useState(false);
  const latest = useRef(trips), ok = useRef(false);
  latest.current = trips;
  const write = () => {
    if (!ok.current) return;
    try { localStorage.setItem(KEY, JSON.stringify(latest.current)); }
    catch { alert("Brak miejsca w pamięci telefonu – usuń część załączników."); }
  };
  useEffect(() => {
    try { setTrips(JSON.parse(localStorage.getItem(KEY) || "[]")); } catch { try { const r = localStorage.getItem(KEY); if (r) localStorage.setItem(KEY + ".bak", r); } catch {} }
    ok.current = true; setReady(true);
    const vis = () => { if (document.visibilityState === "hidden") write(); };
    addEventListener("pagehide", write); document.addEventListener("visibilitychange", vis);
    return () => { removeEventListener("pagehide", write); document.removeEventListener("visibilitychange", vis); };
  }, []);
  useEffect(() => { if (!ready) return; const id = setTimeout(write, 250); return () => clearTimeout(id); }, [trips, ready]);
  return { trips, setTrips, ready };
}

const z = (s: string) => s.replace(/[-:]/g, "").slice(0, 13) + "00";
export function toIcs(t: Trip) {
  const ev = t.legs.map((l) =>
    ["BEGIN:VEVENT", `UID:${l.id}@myticket`, `DTSTAMP:${z(new Date().toISOString())}`,
      `DTSTART:${z(l.dep)}`, `DTEND:${z(l.arr)}`, `SUMMARY:${l.carrier} ${l.train}: ${l.from} → ${l.to}`,
      `LOCATION:${l.from}${l.platform ? ` peron ${l.platform}` : ""}`,
      `DESCRIPTION:${[l.coach && `wagon ${l.coach}`, l.seat && `miejsce ${l.seat}`, l.ticket && `bilet ${l.ticket}`].filter(Boolean).join(", ")}`,
      "BEGIN:VALARM", "TRIGGER:-PT45M", "ACTION:DISPLAY", "DESCRIPTION:Pociąg za 45 min", "END:VALARM", "END:VEVENT"].join("\r\n"));
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//MyTicket//PL", ...ev, "END:VCALENDAR"].join("\r\n");
}
export const shareText = (t: Trip) =>
  `${tripTitle(t)}\n` + t.legs.map((l) =>
    `${dayOf(effDep(l))} ${hm(effDep(l))}–${hm(effArr(l))} ${l.carrier} ${l.train} ${l.from} → ${l.to}` +
    `${l.platform ? `, peron ${l.platform}` : ""}${l.coach ? `, wagon ${l.coach}` : ""}${l.seat ? `, miejsce ${l.seat}` : ""}${l.delay ? ` (+${l.delay} min)` : ""}`).join("\n");
