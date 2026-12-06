import Link from "next/link";

export default function Home() {
  return (
    <div className="mx-auto max-w-2xl space-y-8 py-12 text-center">
      <h1 className="text-4xl font-bold tracking-tight">Greedy World Archive</h1>
      <p className="text-lg text-muted">
        One place for our campaigns: regional maps, battlemaps, lore and handouts from the GM,
        and character sheets for every player.
      </p>
      <div className="flex justify-center gap-3">
        <Link href="/campaigns" className="btn">
          Go to my campaigns
        </Link>
        <Link href="/login?mode=signup" className="btn-ghost">
          Create an account
        </Link>
      </div>
      <div className="grid gap-4 pt-8 text-left sm:grid-cols-3">
        <div className="card">
          <h2 className="font-semibold text-accent">Maps</h2>
          <p className="text-sm text-muted">Upload regional maps and battlemaps and reveal them when the party gets there.</p>
        </div>
        <div className="card">
          <h2 className="font-semibold text-accent">Lore</h2>
          <p className="text-sm text-muted">Write lore entries or upload .txt files, and choose what players can read.</p>
        </div>
        <div className="card">
          <h2 className="font-semibold text-accent">Characters</h2>
          <p className="text-sm text-muted">Players build and update their own character sheets inside each campaign.</p>
        </div>
      </div>
    </div>
  );
}
