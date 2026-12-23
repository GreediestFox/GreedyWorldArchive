import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { CreateCampaignForm } from "@/app/campaigns/campaign-forms";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import type { Role } from "@/lib/types";
import { GmGate } from "./gm-gate";

export const metadata: Metadata = { title: "GM side · Greedy World Archive" };

type Row = {
  campaigns: {
    id: string;
    name: string;
    description: string;
    campaign_members: { role: Role }[];
  } | null;
};

async function GmCampaigns() {
  const t = await getT();
  const { supabase, userId } = await requireUser("/gm");
  const { data, error } = await supabase
    .from("campaign_members")
    .select("campaigns(id, name, description, campaign_members(role))")
    .eq("user_id", userId)
    .eq("role", "gm")
    .order("joined_at", { ascending: false })
    .returns<Row[]>();

  if (error) return <p className="text-bad">{t("Could not load campaigns: {error}", { error: error.message })}</p>;
  const campaigns = (data ?? []).flatMap((r) => (r.campaigns ? [r.campaigns] : []));
  if (!campaigns.length) {
    return (
      <p className="text-muted">
        {t("You are not the GM of any campaign yet. Start one below, or go back to the")}{" "}
        <Link href="/campaigns" className="text-accent underline">{t("player side")}</Link>.
      </p>
    );
  }

  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {campaigns.map((c) => {
        const count = (r: Role) => c.campaign_members.filter((m) => m.role === r).length;
        return (
          <li key={c.id} className="card space-y-3">
            <div>
              <Link href={`/gm/${c.id}`} className="font-head text-2xl font-bold hover:text-accent">{c.name}</Link>
              {c.description && <p className="mt-1 text-sm text-muted">{c.description}</p>}
              <p className="mt-1 text-sm text-muted">
                {count("player") === 1 ? t("1 player") : t("{n} players", { n: count("player") })}
                {count("observer") > 0 && ` · ${t("{n} observing", { n: count("observer") })}`}
                {count("gm") > 1 && ` · ${t("{n} GMs", { n: count("gm") })}`}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href={`/gm/${c.id}`} className="btn">{t("Manage")}</Link>
              <Link href={`/campaigns/${c.id}/session`} className="btn-ghost">{t("Open the table")}</Link>
              <Link href={`/campaigns/${c.id}`} className="btn-ghost">{t("Player side")}</Link>
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export default async function GmHome() {
  const t = await getT();
  return (
    <div className="space-y-8">
      <div className="page-hero hero-bleed text-center">
        <p className="eyebrow">{t("GM side")}</p>
        <h1 className="text-[clamp(1.8rem,4vw,2.5rem)] font-normal">{t("Behind the screen")}</h1>
        <p className="text-muted">{t("The campaigns you run: invite codes, members, observers and session notes.")}</p>
      </div>
      <Suspense fallback={<p className="text-muted">{t("Loading campaigns…")}</p>}>
        <GmGate next="/gm">
          <div className="space-y-8">
            <GmCampaigns />
            <div className="max-w-xl">
              <CreateCampaignForm />
            </div>
          </div>
        </GmGate>
      </Suspense>
    </div>
  );
}
