import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Icon, type IconName } from "@/components/icons";
import { ListSwitch } from "@/components/list-switch";
import { PageHeader } from "@/components/page-header";
import { nameCell, textCell } from "@/components/wiki-cells";
import { WikiTable } from "@/components/wiki-table";
import { getT } from "@/i18n/server";
import { loadCampaign } from "@/lib/campaign";
import { listView } from "@/lib/list-view";
import { kindLabel, type FileKind } from "@/lib/types";

export const metadata: Metadata = { title: "Search · Greedy World Archive" };

const PER_GROUP = 12;

type Hit = { href: string; title: string; detail: string };
type Group = { label: string; icon: IconName; hits: Hit[] };

/** Characters that would break a PostgREST or() filter or act as wildcards. */
function clean(q: string) {
  return q.replace(/[%_,()*\\"'.:]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
}

function excerpt(text: string, q: string) {
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return text.slice(0, 120);
  const start = Math.max(0, i - 50);
  return `${start > 0 ? "…" : ""}${text.slice(start, i + q.length + 70)}…`;
}

/**
 * One box that searches the whole campaign: characters, quests, lore, files,
 * the bestiary and the user's own notebook. The database only returns what
 * this user may see, so players never find hidden things.
 */
async function Results({ id, q }: { id: string; q: string }) {
  const t = await getT();
  const { supabase, userId } = await loadCampaign(id, `/campaigns/${id}/search`);
  const like = `%${q}%`;
  const base = `/campaigns/${id}`;

  const [chars, quests, lore, files, creatures, pages] = await Promise.all([
    supabase.from("characters").select("id, name, class_name, ancestry, level").eq("campaign_id", id)
      .or(`name.ilike.${like},class_name.ilike.${like},ancestry.ilike.${like}`).limit(PER_GROUP),
    supabase.from("quests").select("id, title, description, status").eq("campaign_id", id)
      .or(`title.ilike.${like},description.ilike.${like}`).limit(PER_GROUP),
    supabase.from("lore_entries").select("id, title, body").eq("campaign_id", id)
      .or(`title.ilike.${like},body.ilike.${like}`).limit(PER_GROUP),
    supabase.from("files").select("id, title, description, kind").eq("campaign_id", id)
      .or(`title.ilike.${like},description.ilike.${like}`).limit(PER_GROUP),
    supabase.from("creatures").select("id, name, role, creature_type, description").eq("campaign_id", id)
      .or(`name.ilike.${like},creature_type.ilike.${like},description.ilike.${like}`).limit(PER_GROUP),
    supabase.from("notebook_pages").select("id, title, body").eq("campaign_id", id).eq("user_id", userId)
      .or(`title.ilike.${like},body.ilike.${like}`).limit(PER_GROUP),
  ]);

  const status = { open: t("Open"), done: t("Done"), failed: t("Failed") } as Record<string, string>;
  const groups: Group[] = [
    {
      label: t("Characters"),
      icon: "characters",
      hits: (chars.data ?? []).map((c) => ({
        href: `${base}/characters/${c.id}`,
        title: c.name,
        detail: [c.ancestry, c.class_name && t(c.class_name), `${t("Level")} ${c.level}`].filter(Boolean).join(" "),
      })),
    },
    {
      label: t("Quests"),
      icon: "campaign",
      hits: (quests.data ?? []).map((x) => ({
        href: `${base}/overview#quest-${x.id}`,
        title: x.title,
        detail: `${status[x.status] ?? ""} · ${excerpt(x.description, q)}`,
      })),
    },
    {
      label: t("Lore"),
      icon: "archive",
      hits: (lore.data ?? []).map((x) => ({ href: `${base}/archive/lore/${x.id}`, title: x.title, detail: excerpt(x.body, q) })),
    },
    {
      label: t("Maps and files"),
      icon: "maps",
      hits: (files.data ?? []).map((x) => ({
        href: `${base}/library/${x.id}`,
        title: x.title,
        detail: [t(kindLabel(x.kind as FileKind)), x.description].filter(Boolean).join(" · "),
      })),
    },
    {
      label: t("Bestiary and NPCs"),
      icon: "bestiary",
      hits: (creatures.data ?? []).map((x) => ({
        href: `${base}/bestiary/${x.id}`,
        title: x.name,
        detail: [x.role === "npc" ? t("NPC") : t("Enemy"), x.creature_type].filter(Boolean).join(" · "),
      })),
    },
    {
      label: t("My notebook"),
      icon: "notebook",
      hits: (pages.data ?? []).map((x) => ({
        href: `${base}/notebook/${x.id}`,
        title: x.title || t("Untitled page"),
        detail: excerpt(x.body, q),
      })),
    },
  ].filter((g) => g.hits.length > 0) as Group[];

  if (!groups.length) return <p className="text-muted">{t("Nothing found for “{q}”.", { q })}</p>;
  const view = await listView();
  return (
    <div className="space-y-6">
      <ListSwitch view={view} />
      {groups.map((g) => (
        <section key={g.label} className="space-y-2">
          <h2 className="eyebrow flex items-center gap-2 text-sm">
            <Icon name={g.icon} className="h-4 w-4" /> {g.label} · {g.hits.length}
          </h2>
          {view === "table" ? (
            <WikiTable
              label={g.label}
              cols={[{ key: "name", label: t("Name"), kind: "name" }, { key: "text", label: t("Description"), kind: "text" }]}
              rows={g.hits.map((h) => ({ id: h.href, cells: { name: nameCell(h.title, h.href), text: textCell(h.detail) } }))}
            />
          ) : (
          <ul className="divide-y divide-line/10 border border-line/10 bg-panel">
            {g.hits.map((h) => (
              <li key={h.href}>
                <Link href={h.href} className="block px-4 py-3 transition hover:bg-crimson/15">
                  <span className="block font-head text-lg font-bold" data-no-i18n>{h.title}</span>
                  {h.detail && <span className="block truncate text-sm text-muted" data-no-i18n>{h.detail}</span>}
                </Link>
              </li>
            ))}
          </ul>
          )}
        </section>
      ))}
    </div>
  );
}

async function Search({ params, searchParams }: PageProps<"/campaigns/[id]/search">) {
  const t = await getT();
  const { id } = await params;
  const sp = await searchParams;
  const raw = typeof sp.q === "string" ? sp.q : "";
  const q = clean(raw);
  const { campaign } = await loadCampaign(id, `/campaigns/${id}/search`);

  return (
    <div className="space-y-6">
      <PageHeader back={`/campaigns/${id}`} backLabel={campaign.name} title={t("Search")} />
      <form role="search" action={`/campaigns/${id}/search`} className="flex gap-2">
        <label className="relative min-w-0 flex-1">
          <span className="sr-only">{t("Search the campaign")}</span>
          <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
          <input className="input pl-11" type="search" name="q" defaultValue={raw} autoFocus={!q}
            placeholder={t("Characters, quests, lore, maps, NPCs…")} />
        </label>
        <button className="btn px-5">{t("Search")}</button>
      </form>
      {q.length >= 2 ? (
        <Suspense key={q} fallback={<p className="text-muted">{t("Searching…")}</p>}>
          <Results id={id} q={q} />
        </Suspense>
      ) : (
        raw && <p className="text-muted">{t("Type at least two letters.")}</p>
      )}
    </div>
  );
}

export default async function SearchPage(props: PageProps<"/campaigns/[id]/search">) {
  const t = await getT();
  return (
    <Suspense fallback={<p className="text-muted">{t("Loading…")}</p>}>
      <Search {...props} />
    </Suspense>
  );
}
