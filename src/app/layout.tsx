import type { Metadata } from "next";
import { Almendra, Grenze_Gotisch, IM_Fell_English, IM_Fell_English_SC } from "next/font/google";
import Link from "next/link";
import { Suspense } from "react";
import { UserMenu } from "@/components/user-menu";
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
        <header className="sticky top-0 z-50 border-b border-white/10 bg-panel-2/90 backdrop-blur">
          <nav className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5">
            <Link
              href="/"
              className="whitespace-nowrap font-head text-lg font-bold tracking-[0.14em] text-foreground"
            >
              Greedy World Archive
            </Link>
            <Suspense fallback={null}>
              <UserMenu />
            </Suspense>
          </nav>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-10">{children}</main>
        <footer className="border-t border-white/10 bg-panel-2 px-5 py-8 text-center text-[0.95rem] text-muted">
          <p className="font-sc tracking-[0.12em]">Greedy World Archive</p>
          <p className="mt-1 italic">Maps, lore and heroes for our table.</p>
        </footer>
      </body>
    </html>
  );
}
