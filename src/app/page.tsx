import Link from "next/link";
import { getLang, getT } from "@/i18n/server";

const FEATURES = [
  {
    num: "I",
    title: "Maps",
    text: "Upload regional maps and battlemaps and reveal them when the party gets there.",
  },
  {
    num: "II",
    title: "Lore",
    text: "Write lore entries or upload .txt files, and choose what your players may read.",
  },
  {
    num: "III",
    title: "Characters",
    text: "Players forge and update their own character sheets inside each campaign.",
  },
];

export default async function Home() {
  const t = await getT();
  const de = (await getLang()) === "de";
  return (
    <div className="-my-6 mx-[calc(50%-50vw)] sm:-my-10">
      <section className="page-hero relative overflow-hidden px-5 pb-28 pt-24">
        <div className="mx-auto max-w-6xl">
          <p className="eyebrow mb-4">{t("A tabletop campaign archive")}</p>
          {/* Both languages written out, because of the <em> words. */}
          <h1 className="mb-6 text-[clamp(2.4rem,7vw,4rem)] font-normal leading-[0.95]" data-no-i18n>
            {de ? (
              <>
                Wirst du die Welt <em>kartieren</em>
                <br />
                oder <em>erobern</em>?
              </>
            ) : (
              <>
                Will you <em>map</em> the world
                <br />
                or <em>conquer</em> it?
              </>
            )}
          </h1>
          <p className="max-w-xl text-xl text-[#d4cbbb]">
            {t(
              "One place for our campaigns: regional maps, battlemaps, lore and handouts from the GM, and a character sheet for every player.",
            )}
          </p>
          <div className="mt-8 flex flex-wrap gap-4">
            <Link href="/campaigns" className="btn">
              {t("Enter the archive")}
            </Link>
            <Link href="/login?mode=signup" className="btn btn-ghost px-7 py-2.5">
              {t("Create an account")}
            </Link>
          </div>
        </div>
      </section>

      <section className="band-moss px-5 py-20">
        <div className="mx-auto grid max-w-6xl gap-6 sm:grid-cols-3">
          {FEATURES.map((f) => (
            <div key={f.num} className="border-t-2 border-crimson px-1 pt-4">
              <p className="num">{f.num}</p>
              <h2 className="mb-2 text-2xl font-bold">{t(f.title)}</h2>
              <p className="text-[1.05rem] text-[#ccd2c0]">{t(f.text)}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="px-5 py-20 text-center">
        <h2 className="section-title center">{t("Gather your party")}</h2>
        <p className="mx-auto mt-4 max-w-xl text-muted">
          {t("Start a campaign as the GM and share its invite code, or join a friend's campaign with theirs.")}
        </p>
        <Link href="/campaigns" className="btn mt-8">
          {t("Go to my campaigns")}
        </Link>
      </section>
    </div>
  );
}
