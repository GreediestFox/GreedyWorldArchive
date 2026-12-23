import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import { CharacterSheetForm } from "../sheet-form";
import type { SheetTemplate } from "../templates";
import { getT } from "@/i18n/server";

/**
 * Creating a character starts with "Which character sheet do you want to
 * create?" (the GM's sheet templates), then the sheet's form.
 */
async function NewContent({ params, searchParams }: PageProps<"/campaigns/[id]/characters/new">) {
  const t = await getT();
  const { id } = await params;
  const sp = await searchParams;
  const picked = typeof sp.template === "string" ? sp.template : null;
  const { supabase, userId } = await requireUser(`/campaigns/${id}/characters/new`);
  const [{ data: campaign }, { data: me }, templatesRes] = await Promise.all([
    supabase.from("campaigns").select("name").eq("id", id).maybeSingle(),
    supabase.from("campaign_members").select("role").eq("campaign_id", id).eq("user_id", userId).maybeSingle(),
    supabase.from("sheet_templates").select("*").eq("campaign_id", id).order("name").returns<SheetTemplate[]>(),
  ]);
  // Observers only look.
  if (!campaign || !me || me.role === "observer") notFound();
  // A GM sees their drafts too (marked), players only the published sheets.
  const templates = templatesRes.data ?? [];
  const template = picked ? templates.find((x) => x.id === picked) : undefined;
  const back = `/campaigns/${id}/characters`;

  if (!template && templates.length > 0) {
    return (
      <div className="space-y-6">
        <Link href={back} className="nav-link text-[0.95rem] text-muted hover:text-foreground">← {t("Characters")}</Link>
        <div>
          <p className="eyebrow">{t("New character")}</p>
          <h1 className="text-[clamp(1.8rem,4vw,2.5rem)] font-normal leading-tight">{t("Which character sheet do you want to create?")}</h1>
        </div>
        <ul className="grid gap-3 md:grid-cols-2" data-testid="template-picker">
          {templates.map((x) => (
            <li key={x.id}>
              <Link href={`/campaigns/${id}/characters/new?template=${x.id}`} className="group block border border-border bg-panel p-4 transition hover:border-accent">
                <span className="flex items-center justify-between gap-2">
                  <span className="font-head text-2xl font-bold group-hover:text-accent">{x.name}</span>
                  {!x.published && <span className="chip text-muted">{t("Draft")}</span>}
                </span>
                {x.description && <span className="mt-1 block whitespace-pre-wrap text-sm text-muted">{x.description}</span>}
                <span className="mt-2 block text-sm text-accent">{t("Create with this sheet →")}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Link href={template ? `/campaigns/${id}/characters/new` : back} className="nav-link text-[0.95rem] text-muted hover:text-foreground">
        ← {template ? t("Pick another sheet") : t("Characters")}
      </Link>
      <div>
        <p className="eyebrow">{t("New character")}{template && <> · {template.name}</>}</p>
        <h1 className="text-[clamp(1.8rem,4vw,2.5rem)] font-normal leading-tight">{t("Create your hero")}</h1>
        <p className="mt-2 text-muted">
          {t("Pick a class to fill in its hit die, saving throws and spellcasting. Everything can be changed later.")}
        </p>
      </div>
      <CharacterSheetForm campaignId={id} templateId={template?.id} />
    </div>
  );
}

export default async function NewCharacterPage(props: PageProps<"/campaigns/[id]/characters/new">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Loading…")}</p>}>
      <NewContent {...props} />
    </Suspense>
  );
}
