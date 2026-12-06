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
    <div className="flex items-center gap-3 text-sm">
      <Link href="/campaigns" className="hover:text-accent">
        My campaigns
      </Link>
      <span className="hidden text-muted sm:inline">{email}</span>
      <form action={signOut}>
        <button className="btn-ghost">Log out</button>
      </form>
    </div>
  );
}
