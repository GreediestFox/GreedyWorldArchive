import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { VisibilityBadge } from "@/components/visibility-badge";
import { getT } from "@/i18n/server";
import { loadCampaign } from "@/lib/campaign";
import type { CampaignFile, LoreEntry } from "@/lib/types";
import { previewOf } from "@/modules/library/files";
import { signedUrls } from "@/modules/library/signed-urls";

export const metadata: Metadata = { title: "Archive · Greedy World Archive" };

const TABS = [
  { id: "lore", label: "Lore" },
  { id: "images", label: "Images" },
  { id: "bestiary", label: "Bestiary" },
  { id: "npcs", label: "NPCs" },
] as const;
type Tab = (typeof TABS)[number]["id"];

type CreatureRow = {
  id: string;
  name: string;
  role: "enemy" | "npc";
  creature_type: string;
  challenge: string;
  token_image_path: string | null;
  token_color: string;
  token_label: string;
  visible_to_players: boolean;
};

/**
 * Everything the party has found so far. Players only get what the GM has
 * shared (the database hides the rest): lore, flavour images and handouts,
 * the creatures they fought and the NPCs they met.
 */
async function Archive({ params, searchParams }: PageProps<"/campaigns/[id]/archive">) {
  const t = await getT();
  const { id } = await params;
  const sp = await searchParams;
  const tab: Tab = TABS.some((x) => x.id === sp.tab) ? (sp.tab as Tab) : "lore";
  const base = `/campaigns/${id}/archive`;
  const ctx = await loadCampaign(id, base);
  const { campaign, seesAll } = ctx;

  return (
    <div className="space-y-6">
      <PageHeader
        back={`/campaigns/${id}`}
        backLabel={campaign.name}
        eyebrow={seesAll ? t("Players only see what you shared") : t("What your party has found")}
        title={t("Archive")}
      />
      <nav className="grid grid-cols-4 gap-2 sm:flex" aria-label={t("Archive sections")}>
        {TABS.map((x) => (
          <Link
            key={x.id}
            href={`${base}?tab=${x.id}`}
            className={`px-1 sm:px-4 ${x.id === tab ? "btn py-1.5" : "btn-ghost"}`}
            aria-current={x.id === tab ? "page" : undefined}
          >
            {t(x.label)}
          </Link>
        ))}
      </nav>
      <Suspense fallback={<p className="text-muted">{t("Loading…")}</p>}>
        {tab === "lore" && <LoreTab ctx={ctx} />}
        {tab === "images" && <ImagesTab ctx={ctx} />}
        {(tab === "bestiary" || tab === "npcs") && <CreaturesTab ctx={ctx} role={tab === "npcs" ? "npc" : "enemy"} />}
      </Suspense>
    </div>
  );
}

type Ctx = Awaited<ReturnType<typeof loadCampaign>>;

async function LoreTab({ ctx }: { ctx: Ctx }) {
  const t = await getT();
  const { supabase, campaign, seesAll } = ctx;
  const [loreRes, filesRes] = await Promise.all([
    supabase.from("lore_entries").select("*").eq("campaign_id", campaign.id).order("title").returns<LoreEntry[]>(),
    supabase.from("files").select("*").eq("campaign_id", campaign.id).eq("kind", "lore").order("title").returns<CampaignFile[]>(),
  ]);
  const lore = loreRes.data ?? [];
  const docs = filesRes.data ?? [];
  if (!lore.length && !docs.length) return <p className="text-muted">{t("No lore yet.")}</p>;
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {lore.map((e) => (
        <li key={e.id}>
          <Link href={`/campaigns/${campaign.id}/archive/lore/${e.id}`} className="card block h-full border-l-[3px] border-l-crimson hover:border-accent">
            <div className="flex items-start justify-between gap-2">
              <span className="font-head text-xl font-bold">{e.title}</span>
              {seesAll && <VisibilityBadge visible={e.visible_to_players} />}
            </div>
            <p className="mt-1 line-clamp-3 text-sm text-muted">{e.body}</p>
          </Link>
        </li>
      ))}
      {docs.map((f) => (
        <li key={f.id}>
          <Link href={`/campaigns/${campaign.id}/library/${f.id}`} className="card block h-full hover:border-accent">
            <div className="flex items-start justify-between gap-2">
              <span className="font-head text-xl font-bold">{f.title}</span>
              {seesAll && <VisibilityBadge visible={f.visible_to_players} />}
            </div>
            <p className="mt-1 text-sm text-muted">{t("Lore document")}{f.description ? ` · ${f.description}` : ""}</p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

async function ImagesTab({ ctx }: { ctx: Ctx }) {
  const t = await getT();
  const { supabase, campaign, seesAll } = ctx;
  // Flavour pictures and handouts; maps have their own tile.
  const { data } = await supabase
    .from("files")
    .select("*")
    .eq("campaign_id", campaign.id)
    .in("kind", ["handout", "lore", "other"])
    .like("mime_type", "image/%")
    .order("created_at", { ascending: false })
    .returns<CampaignFile[]>();
  const images = (data ?? []).filter((f) => previewOf(f.mime_type) === "image");
  if (!images.length) return <p className="text-muted">{t("No images yet.")}</p>;
  const urls = await signedUrls(supabase, images.map((f) => f.storage_path));
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {images.map((f) => (
        <li key={f.id}>
          <Link href={`/campaigns/${campaign.id}/library/${f.id}`} className="card card-hover block p-0">
            {/* eslint-disable-next-line @next/next/no-img-element -- signed Supabase URL */}
            <img src={urls.get(f.storage_path)} alt={f.title} className="aspect-square w-full object-cover" loading="lazy" />
            <div className="flex items-center justify-between gap-1 p-2">
              <span className="truncate font-sc text-sm tracking-[0.04em]">{f.title}</span>
              {seesAll && !f.visible_to_players && <span className="chip text-muted">{t("GM only")}</span>}
            </div>
          </Link>
        </li>
      ))}
    </ul>
  );
}

async function CreaturesTab({ ctx, role }: { ctx: Ctx; role: "enemy" | "npc" }) {
  const t = await getT();
  const { supabase, campaign, seesAll } = ctx;
  const { data } = await supabase
    .from("creatures")
    .select("id, name, role, creature_type, challenge, token_image_path, token_color, token_label, visible_to_players")
    .eq("campaign_id", campaign.id)
    .eq("role", role)
    .order("name")
    .returns<CreatureRow[]>();
  const rows = data ?? [];
  if (!rows.length) {
    return <p className="text-muted">{role === "npc" ? t("You have not met anyone yet.") : t("No creatures encountered yet.")}</p>;
  }
  const urls = await signedUrls(supabase, rows.map((c) => c.token_image_path).filter((p): p is string => !!p));
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {rows.map((c) => {
        const url = c.token_image_path ? urls.get(c.token_image_path) : undefined;
        return (
          <li key={c.id}>
            <Link href={`/campaigns/${campaign.id}/bestiary/${c.id}`} className="card flex items-center gap-3 hover:border-accent">
              {url ? (
                // eslint-disable-next-line @next/next/no-img-element -- signed Supabase URL
                <img src={url} alt="" loading="lazy" className="h-14 w-14 shrink-0 rounded-full border border-line/20 object-cover" />
              ) : (
                <span
                  className="grid h-14 w-14 shrink-0 place-items-center rounded-full border border-line/20 font-head text-lg font-bold text-white"
                  style={{ background: c.token_color }}
                >
                  {(c.token_label || c.name).slice(0, 2)}
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate font-head text-xl font-bold">{c.name}</span>
                <span className="block truncate text-sm text-muted">
                  {[c.creature_type, c.challenge && `${t("CR")} ${c.challenge}`].filter(Boolean).join(" · ")}
                </span>
              </span>
              {seesAll && <VisibilityBadge visible={c.visible_to_players} />}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export default async function ArchivePage(props: PageProps<"/campaigns/[id]/archive">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Loading…")}</p>}>
      <Archive {...props} />
    </Suspense>
  );
}
