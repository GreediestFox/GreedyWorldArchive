import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ListSwitch } from "@/components/list-switch";
import { val } from "@/components/wiki-cells";
import { WikiTable } from "@/components/wiki-table";
import { listView } from "@/lib/list-view";
import { loadCampaign } from "@/lib/campaign";
import { ROLE_LABELS, type Role, type SessionNote } from "@/lib/types";
import { MODULES } from "@/modules";
import { NoteForm } from "@/modules/notes/note-form";
import { NotesList } from "@/modules/notes/notes-list";
import { newInviteCode, newObserverCode } from "../actions";
import { CampaignDetailsForm, MemberControls } from "../gm-forms";
import { getT } from "@/i18n/server";
import { requireUser } from "@/lib/auth";
import { GmGate } from "../gm-gate";
import { Icon } from "@/components/icons";

export const metadata: Metadata = { title: "GM side · Greedy World Archive" };

const ROLE_ORDER: Role[] = ["gm", "player", "observer"];

async function GmCampaign({ params }: PageProps<"/gm/[id]">) {
  const t = await getT();
  const { id } = await params;
  const ctx = await loadCampaign(id, `/gm/${id}`);
  const { supabase, userId, campaign, isGm, members } = ctx;
  // Only GMs get behind the screen; everyone else goes to the player side.
  if (!isGm) redirect(`/campaigns/${id}`);

  const [secretRes, notesRes] = await Promise.all([
    supabase.from("campaign_secrets").select("observer_code").eq("campaign_id", id).maybeSingle<{ observer_code: string }>(),
    supabase
      .from("session_notes")
      .select("*")
      .eq("campaign_id", id)
      .order("session_date", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(3)
      .returns<SessionNote[]>(),
  ]);
  const observerCode = secretRes.data?.observer_code;
  const notes = notesRes.data ?? [];
  const view = await listView();
  const sorted = [...members].sort(
    (a, b) =>
      ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role) ||
      (a.profiles?.display_name ?? "").localeCompare(b.profiles?.display_name ?? ""),
  );
  const links = MODULES.filter((m) => m.path && !m.hidden);
  const panels = MODULES.filter((m) => m.Panel);
  const tools = MODULES.flatMap((m) => (m.gmTools ?? []).map((tool) => ({ ...tool, key: `${m.id}:${tool.path}` })));
  const ROMAN = ["IV", "V", "VI", "VII", "VIII", "IX"];

  return (
    <div className="space-y-10">
      <section className="page-hero hero-bleed space-y-3 pb-6">
        <Link href="/gm" className="nav-link text-[0.95rem] text-muted hover:text-foreground">{t("← All your campaigns")}</Link>
        <p className="eyebrow">{t("GM side")}</p>
        <h1 className="text-[clamp(1.8rem,4vw,2.5rem)] font-normal leading-tight">{campaign.name}</h1>
        {campaign.description && <p className="text-muted">{campaign.description}</p>}
        <nav className="flex flex-wrap gap-3 pt-1" aria-label={t("GM tools")}>
          {links.map((m) => (
            <Link key={m.id} href={`/campaigns/${id}/${m.path}`} className={m.primary ? "btn" : "btn-ghost"}>
              {t(m.linkLabel?.(true) ?? m.name)}
            </Link>
          ))}
          <Link href={`/campaigns/${id}`} className="btn-ghost border-accent text-accent">{t("Player side")}</Link>
        </nav>
        {tools.length > 0 && (
          <nav className="card mt-4 space-y-2 border-accent" aria-label={t("At the table")} data-testid="gm-table-tools">
            <p className="eyebrow">{t("At the table")}</p>
            <div className="flex flex-wrap gap-3">
              {tools.map((tool) => (
                <Link
                  key={tool.key}
                  href={`/campaigns/${id}/${tool.path}`}
                  className={`${tool.primary ? "btn" : "btn-ghost"} inline-flex items-center gap-2`}
                >
                  {tool.icon && <Icon name={tool.icon} className="h-5 w-5" />}
                  {t(tool.label)}
                </Link>
              ))}
            </div>
          </nav>
        )}
      </section>

      <section className="space-y-4">
        <p className="num">I</p>
        <h2 className="section-title">{t("Invite codes")}</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="card space-y-3">
            <h3 className="text-2xl font-bold">{t("Players")}</h3>
            <p className="text-sm text-muted">{t("Friends join as players with this code under My campaigns.")}</p>
            <code className="block border border-crimson bg-shade/50 px-3 py-2 font-mono text-lg text-accent" data-testid="invite-code">
              {campaign.invite_code}
            </code>
            <form action={newInviteCode.bind(null, id)}>
              <button className="btn-ghost text-sm">{t("New code (the old one stops working)")}</button>
            </form>
          </div>
          <div className="card space-y-3">
            <h3 className="text-2xl font-bold">{t("Observer")}</h3>
            <p className="text-sm text-muted">
              {t("For your tablet: sign in there with a second account and join with this code. It sees what the players see at the table, every character sheet, the whole bestiary, all lore and your session notes, and can change nothing. Keep this code to yourself.")}
            </p>
            {observerCode ? (
              <code className="block border border-line/20 bg-shade/50 px-3 py-2 font-mono text-lg" data-testid="observer-code">
                {observerCode}
              </code>
            ) : (
              <p className="text-sm text-bad">{t("No observer code yet. The database update 0008 has not been run.")}</p>
            )}
            <form action={newObserverCode.bind(null, id)}>
              <button className="btn-ghost text-sm">{t("New code (the old one stops working)")}</button>
            </form>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <p className="num">II</p>
        <h2 className="section-title">{t("Members")}</h2>
        <ListSwitch view={view} />
        {view === "table" ? (
          <WikiTable
            label={t("Members")}
            cols={[
              { key: "name", label: t("Name"), kind: "name" },
              { key: "role", label: t("Role") },
              { key: "actions", label: t("Actions"), fixed: true, wrap: true },
            ]}
            rows={sorted.map((m) => {
              const name = m.profiles?.display_name || t("Unknown");
              return {
                id: m.user_id,
                cells: {
                  name: val(name, <><b>{name}</b>{m.user_id === userId && <span className="ml-2 text-sm text-muted">{t("(you)")}</span>}</>),
                  role: val(ROLE_ORDER.indexOf(m.role), t(ROLE_LABELS[m.role])),
                  actions: val(1, <div className="lg:min-w-64"><MemberControls campaignId={id} userId={m.user_id} role={m.role} isMe={m.user_id === userId} /></div>),
                },
              };
            })}
          />
        ) : <ul className="divide-y divide-line/10 border border-line/10 bg-panel">
          {sorted.map((m) => (
            <li key={m.user_id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <span>
                <span className="font-head text-lg font-bold">{m.profiles?.display_name || t("Unknown")}</span>
                {m.user_id === userId && <span className="ml-2 text-sm text-muted">{t("(you)")}</span>}
                <span className="chip ml-3 text-accent">{t(ROLE_LABELS[m.role])}</span>
              </span>
              <MemberControls campaignId={id} userId={m.user_id} role={m.role} isMe={m.user_id === userId} />
            </li>
          ))}
        </ul>}
        <p className="text-sm text-muted">{t("A campaign always keeps at least one GM. Removing someone does not delete their characters.")}</p>
      </section>

      <section className="space-y-4">
        <p className="num">III</p>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="section-title">{t("Session notes")}</h2>
          <Link href={`/campaigns/${id}/notes`} className="btn-ghost">{t("All notes →")}</Link>
        </div>
        <NotesList campaignId={id} notes={notes} canEdit />
        <details className="card">
          <summary className="cursor-pointer font-head text-2xl font-bold">{t("+ New session note")}</summary>
          <div className="mt-4">
            <NoteForm campaignId={id} />
          </div>
        </details>
      </section>

      {panels.map((m, i) => {
        const Panel = m.Panel!;
        return (
          <Suspense key={m.id} fallback={<p className="text-sm text-muted">{t("Loading…")}</p>}>
            <Panel ctx={ctx} number={ROMAN[i] ?? String(i + 4)} />
          </Suspense>
        );
      })}

      <section className="space-y-4">
        <p className="num">{ROMAN[panels.length] ?? String(panels.length + 4)}</p>
        <h2 className="section-title">{t("Campaign")}</h2>
        <div className="max-w-xl">
          <CampaignDetailsForm campaignId={id} name={campaign.name} description={campaign.description} />
        </div>
      </section>
    </div>
  );
}

/** Players go straight to the player side; GMs meet the GM password first. */
async function Gated(props: PageProps<"/gm/[id]">) {
  const { id } = await props.params;
  const { supabase, userId } = await requireUser(`/gm/${id}`);
  const { data } = await supabase
    .from("campaign_members")
    .select("role")
    .eq("campaign_id", id)
    .eq("user_id", userId)
    .maybeSingle<{ role: Role }>();
  if (data?.role !== "gm") redirect(`/campaigns/${id}`);
  return (
    <GmGate next={`/gm/${id}`}>
      <GmCampaign {...props} />
    </GmGate>
  );
}

export default async function GmCampaignPage(props: PageProps<"/gm/[id]">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Loading…")}</p>}>
      <Gated {...props} />
    </Suspense>
  );
}
