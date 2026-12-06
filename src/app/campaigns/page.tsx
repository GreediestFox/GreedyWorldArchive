import Link from "next/link";
import { Suspense } from "react";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { ROLE_LABELS, type Role } from "@/lib/types";
import { CreateCampaignForm, JoinCampaignForm } from "./campaign-forms";

type Row = { role: Role; campaigns: { id: string; name: string; description: string } | null };

async function CampaignList() {
  const t = await getT();
  const { supabase, userId } = await requireUser("/campaigns");
  const { data, error } = await supabase
    .from("campaign_members")
    .select("role, campaigns(id, name, description)")
    .eq("user_id", userId)
    .order("joined_at", { ascending: false })
    .returns<Row[]>();

  if (error) return <p className="text-[#f26457]">{t("Could not load campaigns: {error}", { error: error.message })}</p>;
  if (!data?.length) {
    return <p className="text-muted">{t("You are not in any campaign yet. Start one or join with an invite code.")}</p>;
  }

  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {data.map(({ role, campaigns: c }) =>
        c ? (
          <li key={c.id}>
            <Link href={`/campaigns/${c.id}`} className="card block hover:border-accent">
              <div className="flex items-center justify-between">
                <span className="font-head text-2xl font-bold">{c.name}</span>
                <span className="chip text-accent">{t(ROLE_LABELS[role])}</span>
              </div>
              {c.description && <p className="mt-1 text-sm text-muted">{c.description}</p>}
            </Link>
          </li>
        ) : null,
      )}
    </ul>
  );
}

export default async function CampaignsPage() {
  const t = await getT();
  return (
    <div className="space-y-8">
      <div className="page-hero -mx-5 -mt-10 px-5 pt-10 text-center">
        <p className="eyebrow">{t("Your table")}</p>
        <h1 className="text-[clamp(2.5rem,7vw,4.5rem)] font-bold">{t("My campaigns")}</h1>
      </div>
      <Suspense fallback={<p className="text-muted">{t("Loading campaigns…")}</p>}>
        <CampaignList />
      </Suspense>
      <div className="grid gap-4 sm:grid-cols-2">
        <CreateCampaignForm />
        <JoinCampaignForm />
      </div>
    </div>
  );
}
