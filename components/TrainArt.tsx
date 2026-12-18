"use client";
import { useId, useState } from "react";

type Pal = { body: string; low: string; stripe: string; door: string };

/* Flat livery colours, one per carrier. Transparent background. */
const PAL: Record<string, Pal> = {
  IC:   { body: "#e9ebf0", low: "#18305f", stripe: "#f0b323", door: "#18305f" },
  "KŚ": { body: "#e8efe9", low: "#1f7a4d", stripe: "#f0b323", door: "#1f7a4d" },
  PR:   { body: "#eef0f2", low: "#b8420f", stripe: "#1d4f91", door: "#1d4f91" },
  KM:   { body: "#eeeeee", low: "#b3202e", stripe: "#f0b323", door: "#b3202e" },
  SKM:  { body: "#e8eff6", low: "#0a6ebd", stripe: "#f0b323", door: "#0a6ebd" },
  WKD:  { body: "#ece8f1", low: "#6b3fa0", stripe: "#f0b323", door: "#6b3fa0" },
  Inny: { body: "#e9eaec", low: "#4b5563", stripe: "#9aa1ac", door: "#4b5563" },
};

/* Optional real photos: drop a transparent PNG into public/trains/ named like this
   (ic.png, ks.png, pr.png, km.png, skm.png, wkd.png) and it replaces the vector art. */
const FILE: Record<string, string> = { IC: "ic", "KŚ": "ks", PR: "pr", KM: "km", SKM: "skm", WKD: "wkd" };

function Vector({ carrier }: { carrier: string }) {
  const p = PAL[carrier] ?? PAL.Inny;
  const id = useId().replace(/:/g, "");
  const cars = [0, 1, 2];
  return (
    <svg viewBox="0 0 300 72" role="img" aria-label={`Pociąg ${carrier}`} className="art">
      <defs>
        <clipPath id={id}>
          <path d="M6 12H250Q290 14 297 46V54H6Q2 54 2 48V18Q2 12 6 12Z" />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id})`}>
        <rect x="0" y="8" width="300" height="50" fill={p.body} />
        <rect x="0" y="40" width="300" height="12" fill={p.low} />
        <rect x="0" y="37" width="300" height="3" fill={p.stripe} />
        {cars.map((i) => {
          const x = 10 + i * 80;
          return (
            <g key={i}>
              <rect x={x} y="19" width="17" height="13" rx="3" fill="#2b3a4a" opacity=".85" />
              <rect x={x + 22} y="19" width="17" height="13" rx="3" fill="#2b3a4a" opacity=".85" />
              <rect x={x + 44} y="15" width="12" height="25" rx="2.5" fill={p.door} />
              <rect x={x + 47} y="19" width="6" height="12" rx="1.5" fill="#2b3a4a" opacity=".6" />
              <rect x={x + 61} y="19" width="14" height="13" rx="3" fill="#2b3a4a" opacity=".85" />
              {i < 2 && <rect x={x + 78} y="12" width="2" height="42" fill="#1a1f2b" opacity=".25" />}
            </g>
          );
        })}
        <path d="M254 19H268Q286 21 294 38H254Z" fill="#22303f" />
      </g>
      <rect x="10" y="54" width="280" height="4" rx="2" fill="#2a2d34" />
      {[34, 62, 114, 142, 194, 222, 262].map((x) => <circle key={x} cx={x} cy="62" r="5" fill="#2a2d34" />)}
      <path d="M132 12L141 3H159L168 12" fill="none" stroke="#2a2d34" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

export default function TrainArt({ carrier }: { carrier: string }) {
  const [bad, setBad] = useState(false);
  const f = FILE[carrier];
  if (f && !bad) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className="art photo" src={`/trains/${f}.png`} alt={`Pociąg ${carrier}`} onError={() => setBad(true)} />;
  }
  return <Vector carrier={carrier} />;
}
