"use client";

import { useState } from "react";
import type { Celebrity } from "@/lib/tools/celebrity";
import { CelebrityDetails } from "./CelebrityDetails";
import { CelebritySearch, ResultActions } from "./CelebritySearch";

/** The celebrity net worth lookup: estimated net worth and profile facts from API Ninjas. */
export function CelebrityNetWorthTool() {
  const [p, setP] = useState<Celebrity | null>(null);
  const [lookedUp, setLookedUp] = useState("");
  const pick = (c: Celebrity) => {
    setP(c);
    setLookedUp(new Intl.DateTimeFormat("en-US", { year: "numeric", month: "long", day: "numeric" }).format(new Date()));
  };
  const copyText = p
    ? `${p.name} · Estimated Net Worth: ${p.netWorthText ?? "Not Available"}${p.nationality ? ` · Nationality: ${p.nationality}` : ""}${p.occupations.length ? ` · Occupation: ${p.occupations.slice(0, 3).join(", ")}` : ""} | TalkTrend Magazine`
    : "";
  return (
    <div className={`ct-tool ct-tool-worth${p ? " has-details" : ""}`}>
      <div className="ct-inputs">
        <CelebritySearch id="cni-celeb-search" buttonLabel="LOOK UP" onPick={pick} />
      </div>
      <div className="ct-result" aria-live="polite">
        {!p ? (
          <p className="ct-empty">💰 Search for a celebrity above to see their net worth profile</p>
        ) : (
          <>
            <p className="ct-result-name">{p.name.toUpperCase()}</p>
            <p className="ct-result-label">Estimated Net Worth</p>
            <p className="ct-big">{p.netWorthText ?? "Not Available"}</p>
            {p.wealthTier && <span className="ct-tag">{p.wealthTier}</span>}
            {/* Audit 2026-12-09: name the provider and the lookup date; this is not verified wealth. */}
            <p className="ct-sub">
              Source: API Ninjas celebrity database · looked up {lookedUp}. An estimate, not verified wealth.
            </p>
            <div className="ct-cells">
              <div>
                <span>Nationality</span>
                <strong>{p.nationality ?? "—"}</strong>
              </div>
              <div>
                <span>Occupation</span>
                <strong>{p.occupations.slice(0, 2).join(", ") || "—"}</strong>
              </div>
              <div>
                <span>Status</span>
                <strong>{p.isAlive ? "Active" : "Deceased"}</strong>
              </div>
            </div>
            <ResultActions text={copyText} title="Celebrity Net Worth Calculator" />
          </>
        )}
      </div>
      {/* Beside the result on wide screens (see .ct-tool-worth), so no column is left empty. */}
      {p && <CelebrityDetails person={p} />}
    </div>
  );
}
