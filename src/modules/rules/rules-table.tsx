import Link from "next/link";
import { iconCell, nameCell, tagsCell, textCell, val } from "@/components/wiki-cells";
import { WikiTable, type WikiCell, type WikiCol } from "@/components/wiki-table";
import { getT } from "@/i18n/server";
import { CHOICE_LABELS, KIND_FIELDS, RULE_KINDS, type KindField, type RuleEntry, type RuleKind } from "./types";

/** Values that share one "More values" column, so the table fits on the screen. */
const MINOR = new Set(["wclass", "damage_type", "skill", "skill_min", "magazine", "hands", "durability", "faction", "boxes", "hits", "ap", "move", "stack", "icon"]);

/** Rules entries as a wiki table; inside one folder its own values are the columns. */
export async function RulesTable({ entries, links, campaignId, folder, isGm, label }: {
  entries: RuleEntry[];
  links: Record<string, string>;
  campaignId: string;
  /** The folder's kind; null = entries of all kinds. */
  folder: RuleKind | null;
  isGm: boolean;
  label: string;
}) {
  const t = await getT();
  const all = folder ? KIND_FIELDS[folder] : [];
  const fields = all.filter((f) => !MINOR.has(f.key));
  const minor = all.filter((f) => MINOR.has(f.key));
  // Weapons are long, everything else is closer to a square.
  const wide = folder === "weapon";

  const field = (e: RuleEntry, f: KindField): WikiCell => {
    const v = e.data[f.key];
    if (v === undefined || v === null || v === "") return { v: null };
    if (f.type === "choice") return val(t(CHOICE_LABELS[String(v)] ?? String(v)));
    return val(f.type === "number" && Number.isFinite(Number(v)) ? Number(v) : String(v));
  };

  const more = (e: RuleEntry): WikiCell => {
    const list = minor.map((f) => ({ label: t(f.label), v: field(e, f).v })).filter((x) => x.v !== null);
    if (minor.length && e.tags.length) list.push({ label: t("Tags"), v: e.tags.join(", ") });
    return val(list.map((x) => `${x.label} ${x.v}`).join(" "), (
      <span className="block space-y-0.5 text-[0.9rem]">
        {list.map((x) => <span key={x.label} className="block"><span className="text-muted">{x.label}:</span> {x.v}</span>)}
      </span>
    ));
  };

  const cols: WikiCol[] = [
    { key: "name", label: t("Name"), kind: "name" },
    { key: "image", label: t("Picture"), kind: wide ? "widePic" : "pic" },
    { key: "kind", label: t("Kind") },
    { key: "max", label: t("Maximum") },
    ...fields.map((f) => ({ key: `d_${f.key}`, label: t(f.label), wrap: true })),
    { key: "more", label: t("More values"), kind: "text", fixed: true },
    { key: "desc", label: t("Description"), kind: "text" },
    { key: "tags", label: t("Tags"), wrap: true },
  ];
  return (
    <WikiTable
      label={label}
      cols={cols}
      rows={entries.map((e) => {
        const href = `/campaigns/${campaignId}/rules/${e.id}`;
        return {
          id: e.id,
          dim: e.hidden,
          cells: {
            name: nameCell(e.name, href, (
              <>
                {e.hidden && <span className="ml-1 text-[0.8rem] text-muted" title={t("Left off the players' list")}>⊘</span>}
                {isGm && <Link href={`/gm/${campaignId}/rules/${e.id}`} className="ml-1.5 text-[0.85rem] text-muted hover:text-accent" aria-label={t("Edit {name}", { name: e.name })}>✎</Link>}
              </>
            )),
            image: iconCell(e.name, href, e.icon_path ? links[e.icon_path] : null, wide),
            kind: folder ? undefined : val(t(RULE_KINDS.find((k) => k.kind === e.kind)!.title)),
            max: val(e.max_value),
            ...Object.fromEntries(fields.map((f) => [`d_${f.key}`, field(e, f)])),
            more: more(e),
            desc: textCell(e.short_desc),
            tags: minor.length ? undefined : tagsCell(e.tags),
          },
        };
      })}
    />
  );
}
