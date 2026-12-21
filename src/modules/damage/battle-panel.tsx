"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { useT } from "@/i18n/client";
import { isBallistic, magazineSize } from "@/modules/rules/ammo";
import type { RuleEntry } from "@/modules/rules/types";
import { battleStep, combatStep } from "./actions";
import { fireModes } from "./ballistics";
import type { DcsSettings } from "./dcs";
import type { DcsCharacter } from "./data";
import { StatusChip } from "./status-ui";

/**
 * GM: the running battle. Start it (magazines fill from the inventory), go
 * to the next round (everyone gets their actions and move back), end it
 * (magazines fill again). Per character: actions and move left, their guns'
 * magazines, and the steps that cost an action.
 */
export function BattlePanel({ campaignId, settings, characters, entries }: { campaignId: string; settings: DcsSettings; characters: DcsCharacter[]; entries: RuleEntry[] }) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const b = settings.battle;
  const byId = new Map(entries.map((e) => [e.id, e]));
  const run = (f: () => Promise<{ error?: string; loaded?: number }>, ok?: string) =>
    start(async () => {
      const r = await f();
      setMsg(r.error ? { error: r.error } : ok ? { ok } : null);
      if (!r.error) router.refresh();
    });
  const dots = (left: number, of: number, sym: string) => Array.from({ length: Math.max(of, left) }, (_, i) => (i < left ? sym : "·")).join(" ");

  return (
    <section className="card space-y-3" data-testid="battle-panel">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold">
          {b.active ? t("Battle · round {n}", { n: b.round }) : t("No battle running")}
        </h2>
        <div className="flex flex-wrap gap-2">
          {b.active ? (
            <>
              <button type="button" className="btn" disabled={pending} onClick={() => run(() => battleStep(campaignId, "next"))} data-testid="battle-next">{t("Next round")}</button>
              <button type="button" className="btn-ghost" disabled={pending} onClick={() => run(() => battleStep(campaignId, "end"), t("Battle over. Magazines were filled from the inventory."))} data-testid="battle-end">{t("End battle")}</button>
            </>
          ) : (
            <button type="button" className="btn" disabled={pending} onClick={() => run(() => battleStep(campaignId, "start"), t("Round 1. Magazines were filled from the inventory."))} data-testid="battle-start">{t("Start battle")}</button>
          )}
        </div>
      </div>
      <p className="text-[0.85rem] text-muted">{t("Every round: {ap} actions and {move} move. A shot, Nachladen and Repetieren cost an action.", { ap: settings.ap, move: settings.move })} {t("Next round also does the status effects' damage and counts them down.")}</p>
      {msg?.error && <p className="text-sm text-bad">{msg.error}</p>}
      {msg?.ok && <p className="text-sm text-good">{msg.ok}</p>}
      {b.active && (
        <ul className="divide-y divide-line/15">
          {characters.map((c) => {
            const guns = Object.entries(c.guns ?? {}).map(([eid, g]) => ({ e: byId.get(eid), g })).filter((x) => x.e && isBallistic(x.e));
            return (
              <li key={c.id} className="space-y-1 py-2" data-testid="battle-row">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-bold">{c.name}</p>
                  <p className="font-mono text-sm" data-no-i18n>
                    {t("Actions")} <b className="text-accent">{dots(c.turn.ap, settings.ap, "●")}</b> · {t("Move")} <b className="text-accent">{dots(c.turn.move, settings.move, "●")}</b>
                  </p>
                </div>
                {c.statuses.length > 0 && (
                  <div className="flex flex-wrap gap-1.5" data-testid="battle-statuses">
                    {c.statuses.map((s) => <StatusChip key={s.entryId} s={s} />)}
                  </div>
                )}
                {guns.map(({ e, g }) => {
                  const cap = magazineSize(e!);
                  const n = g.mag?.n ?? 0;
                  const ammo = g.mag ? byId.get(g.mag.entryId)?.name : null;
                  const bolt = fireModes(e).some((m) => m.bolt);
                  const cycle = bolt && c.turn.cycle.includes(g.uid);
                  return (
                    <div key={g.uid} className="flex flex-wrap items-center gap-2 text-sm">
                      <span>{e!.name}</span>
                      <span className={`font-mono ${n === 0 ? "text-bad" : ""}`} data-no-i18n>{n}{cap ? ` / ${cap}` : ""}{ammo ? ` · ${ammo}` : ""}</span>
                      {cycle && <span className="chip text-bad">{t("needs Repetieren")}</span>}
                      {(cap === 0 || n < cap) && (
                        <button type="button" className="btn-ghost px-2 py-0.5 text-sm" disabled={pending || c.turn.ap <= 0} onClick={() => run(() => combatStep(campaignId, c.id, "reload", g.uid))}>{t("Nachladen (1 action)")}</button>
                      )}
                      {cycle && (
                        <button type="button" className="btn-ghost px-2 py-0.5 text-sm" disabled={pending || c.turn.ap <= 0} onClick={() => run(() => combatStep(campaignId, c.id, "cycle", g.uid))}>{t("Repetieren (1 action)")}</button>
                      )}
                    </div>
                  );
                })}
                <div className="flex flex-wrap gap-2">
                  <button type="button" className="btn-ghost px-2 py-0.5 text-sm" disabled={pending || c.turn.move <= 0} onClick={() => run(() => combatStep(campaignId, c.id, "move"))}>{t("Move")}</button>
                  <button type="button" className="btn-ghost px-2 py-0.5 text-sm" disabled={pending || c.turn.ap <= 0} onClick={() => run(() => combatStep(campaignId, c.id, "act"))}>{t("Other action")}</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
