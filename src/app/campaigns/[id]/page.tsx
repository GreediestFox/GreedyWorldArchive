import Link from "next/link";
import { Suspense } from "react";
import { loadCampaign } from "@/lib/campaign";
import { MODULES } from "@/modules";

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"];

// The campaign's home: a header with a button per module page, then each
// module's own section (its "panel"). The modules are listed in src/modules/index.ts.
async function CampaignContent({ params }: PageProps<"/campaigns/[id]">) {
  const { id } = await params;
  const ctx = await loadCampaign(id, `/campaigns/${id}`);
  const { campaign, isGm, members } = ctx;
  const links = MODULES.filter((m) => m.path);
  const panels = MODULES.filter((m) => m.Panel);

  return (
    <div className="space-y-10">
      <section className="page-hero -mx-5 -mt-10 space-y-3 px-5 pb-6 pt-10">
        <Link href="/campaigns" className="nav-link text-[0.95rem] text-muted hover:text-foreground">← All campaigns</Link>
        <p className="eyebrow">{isGm ? "You are the GM" : "You are a player"}</p>
        <h1 className="text-[clamp(2.5rem,6vw,4.5rem)] font-bold leading-none">{campaign.name}</h1>
        {campaign.description && <p className="text-muted">{campaign.description}</p>}
        <nav className="flex flex-wrap gap-3 pt-1" aria-label="Campaign modules">
          {links.map((m) => (
            <Link key={m.id} href={`/campaigns/${campaign.id}/${m.path}`} className={m.primary ? "btn" : "btn-ghost"}>
              {m.linkLabel?.(isGm) ?? m.name}
            </Link>
          ))}
        </nav>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          <span>
            Party:{" "}
            {members.map((m) => `${m.profiles?.display_name || "Unknown"}${m.role === "gm" ? " (GM)" : ""}`).join(", ")}
          </span>
          {isGm && (
            <span>
              Invite code: <code className="border border-crimson bg-black/50 px-2 py-0.5 font-mono text-accent">{campaign.invite_code}</code>
            </span>
          )}
        </div>
      </section>

      {panels.map((m, i) => {
        const Panel = m.Panel!;
        return (
          <Suspense key={m.id} fallback={<p className="text-sm text-muted">Loading {m.name.toLowerCase()}…</p>}>
            <Panel ctx={ctx} number={ROMAN[i] ?? String(i + 1)} />
          </Suspense>
        );
      })}
    </div>
  );
}

export default function CampaignPage(props: PageProps<"/campaigns/[id]">) {
  return (
    <Suspense fallback={<p className="text-muted">Loading campaign…</p>}>
      <CampaignContent {...props} />
    </Suspense>
  );
}
