import Link from "next/link";
import { signOut } from "@/app/actions";
import { createClient } from "@/lib/supabase/server";

export async function UserMenu() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const email = data?.claims?.email as string | undefined;

  if (!data?.claims) {
    return (
      <Link href="/login" className="btn-ghost">
        Log in
      </Link>
    );
  }

  return (
    <div className="flex items-center gap-5">
      <Link href="/campaigns" className="nav-link">
        My campaigns
      </Link>
      <span className="hidden text-[0.95rem] italic text-muted md:inline">{email}</span>
      <form action={signOut}>
        <button className="btn-ghost">Log out</button>
      </form>
    </div>
  );
}
