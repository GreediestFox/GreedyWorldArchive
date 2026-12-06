import type { Metadata } from "next";
import { Almendra, Grenze_Gotisch, IM_Fell_English, IM_Fell_English_SC } from "next/font/google";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { LangSwitch } from "@/components/lang-switch";
import { UserMenu } from "@/components/user-menu";
import { LangRoot } from "@/i18n/lang-root";
import { getT } from "@/i18n/server";
import "./globals.css";

const almendra = Almendra({ variable: "--font-almendra", weight: "700", subsets: ["latin", "latin-ext"] });
const grenze = Grenze_Gotisch({ variable: "--font-grenze", weight: ["500", "700", "900"], subsets: ["latin", "latin-ext"] });
const fell = IM_Fell_English({ variable: "--font-fell", weight: "400", style: ["normal", "italic"], subsets: ["latin"] });
const fellSc = IM_Fell_English_SC({ variable: "--font-fell-sc", weight: "400", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Greedy World Archive",
  description: "Maps, lore, battlemaps and characters for our tabletop campaigns.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${almendra.variable} ${grenze.variable} ${fell.variable} ${fellSc.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        {/* Everything reads the visitor's language (a cookie), so it streams in behind this boundary. */}
        <Suspense fallback={<Header />}>
          <LangRoot>
            <Header>
              <LangSwitch />
              <Suspense fallback={null}>
                <UserMenu />
              </Suspense>
            </Header>
            <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-10">{children}</main>
            <Footer />
          </LangRoot>
        </Suspense>
      </body>
    </html>
  );
}

function Header({ children }: { children?: ReactNode }) {
  return (
    <header className="sticky top-0 z-50 border-b border-white/10 bg-panel-2/90 backdrop-blur">
      <nav className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5">
        <Link href="/" className="whitespace-nowrap font-head text-lg font-bold tracking-[0.14em] text-foreground" data-no-i18n>
          Greedy World Archive
        </Link>
        <div className="flex items-center gap-5">{children}</div>
      </nav>
    </header>
  );
}

async function Footer() {
  const t = await getT();
  return (
    <footer className="border-t border-white/10 bg-panel-2 px-5 py-8 text-center text-[0.95rem] text-muted">
      <p className="font-sc tracking-[0.12em]" data-no-i18n>Greedy World Archive</p>
      <p className="mt-1 italic">{t("Maps, lore and heroes for our table.")}</p>
    </footer>
  );
}
