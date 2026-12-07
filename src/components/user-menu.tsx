import Link from "next/link";
import { signOut } from "@/app/actions";
import { getT } from "@/i18n/server";
import { getGmLock } from "@/lib/gm-lock";
import { createClient } from "@/lib/supabase/server";
import { SideSwitch } from "./side-switch";

export async function UserMenu() {
  const t = await getT();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = data?.claims?.email as string | undefined;

  if (!data?.claims) {
    return (
      <Link href="/login?mode=login" className="btn-ghost">
        {t("Log in")}
      </Link>
    );
  }

  // The GM side switch only shows for people who run at least one campaign.
  const { count } = await supabase
    .from("campaign_members")
    .select("campaign_id", { count: "exact", head: true })
    .eq("user_id", data.claims.sub)
    .eq("role", "gm");
  const isGm = (count ?? 0) > 0;
  const lock = isGm ? await getGmLock(supabase) : null;

  return (
    <div className="flex flex-col items-start gap-4 md:flex-row md:items-center md:gap-5">
      {lock && <SideSwitch locked={!lock.unlocked} canLock={lock.unlocked && lock.hasPassword} />}
      <Link href="/campaigns" className="nav-link">
        {t("My campaigns")}
      </Link>
      <span className="hidden text-[0.95rem] italic text-muted md:inline">{email}</span>
      <form action={signOut}>
        <button className="btn-ghost">{t("Log out")}</button>
      </form>
    </div>
  );
}
