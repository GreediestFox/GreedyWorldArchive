import Link from "next/link";
import type { Character } from "@/lib/types";
import type { CampaignContext } from "@/modules/types";
import { getT } from "@/i18n/server";

/** Campaign home: the party's character sheets. */
export async function CharactersPanel({ ctx, number }: { ctx: CampaignContext; number: string }) {
  const t = await getT();
  const { supabase, campaign, nameOf, isObserver } = ctx;
  const { data } = await supabase.from("characters").select("*").eq("campaign_id", campaign.id).order("name").returns<Character[]>();
  const characters = data ?? [];

  return (
    <section className="space-y-4">
      <p className="num">{number}</p>
      <h2 className="section-title">{t("Characters")}</h2>
      {characters.length === 0 && <p className="text-sm text-muted">{t("No characters yet.")}</p>}
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {characters.map((c) => (
          <li key={c.id}>
            <Link href={`/campaigns/${campaign.id}/characters/${c.id}`} className="card block hover:border-accent">
              <div className="font-head text-xl font-bold">{c.name}</div>
              <div className="text-sm text-muted">
                {[c.ancestry, c.class_name].filter(Boolean).join(" ")} {t("· Level")} {c.level}
              </div>
              <div className="mt-1 text-sm text-muted">
                {t("HP")} {c.hp_current}/{c.hp_max}{c.hp_temp > 0 ? ` (+${c.hp_temp})` : ""} {t("· AC")} {c.armor_class} {t("· played by")} {nameOf(c.owner_id)}
              </div>
              {c.conditions?.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1">
                  {c.conditions.map((x) => <span key={x} className="chip text-accent">{x}</span>)}
                </div>
              )}
            </Link>
          </li>
        ))}
      </ul>
      {!isObserver && (
        <Link href={`/campaigns/${campaign.id}/characters/new`} className="btn inline-flex">
          {t("Create a character")}
        </Link>
      )}
    </section>
  );
}
