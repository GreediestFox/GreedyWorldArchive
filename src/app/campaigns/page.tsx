import Link from "next/link";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import type { Role } from "@/lib/types";
import { CreateCampaignForm, JoinCampaignForm } from "./campaign-forms";

type Row = { role: Role; campaigns: { id: string; name: string; description: string } | null };

async function CampaignList() {
  const { supabase, userId } = await requireUser("/campaigns");
  const { data, error } = await supabase
    .from("campaign_members")
    .select("role, campaigns(id, name, description)")
    .eq("user_id", userId)
    .order("joined_at", { ascending: false })
    .returns<Row[]>();

  if (error) return <p className="text-[#f26457]">Could not load campaigns: {error.message}</p>;
  if (!data?.length) {
    return <p className="text-muted">You are not in any campaign yet. Start one or join with an invite code.</p>;
  }

  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {data.map(({ role, campaigns: c }) =>
        c ? (
          <li key={c.id}>
            <Link href={`/campaigns/${c.id}`} className="card block hover:border-accent">
              <div className="flex items-center justify-between">
                <span className="font-head text-2xl font-bold">{c.name}</span>
                <span className="chip text-accent">{role === "gm" ? "GM" : "Player"}</span>
              </div>
              {c.description && <p className="mt-1 text-sm text-muted">{c.description}</p>}
            </Link>
          </li>
        ) : null,
      )}
    </ul>
  );
}

export default function CampaignsPage() {
  return (
    <div className="space-y-8">
      <div className="page-hero -mx-5 -mt-10 px-5 pt-10 text-center">
        <p className="eyebrow">Your table</p>
        <h1 className="text-[clamp(2.5rem,7vw,4.5rem)] font-bold">My campaigns</h1>
      </div>
      <Suspense fallback={<p className="text-muted">Loading campaigns…</p>}>
        <CampaignList />
      </Suspense>
      <div className="grid gap-4 sm:grid-cols-2">
        <CreateCampaignForm />
        <JoinCampaignForm />
      </div>
    </div>
  );
}
