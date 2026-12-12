import type { ReactNode } from "react";
import { Fraunces, Inter } from "next/font/google";
import "./globals.css";
// Member D's design system (src/ui). Loaded for the elf character; class names do not overlap globals.css.
// base.css is left out on purpose: it restyles body and headings, which this page already does.
import "@/ui/tokens.css";
import "@/ui/screens.css";
import { ElfSessionProvider } from "@/session/ElfSession";

const serif = Fraunces({ subsets: ["latin"], display: "swap", variable: "--font-serif", style: ["normal", "italic"] });
const sans = Inter({ subsets: ["latin"], display: "swap", variable: "--font-sans" });

export const metadata = { title: "Le Lutin Vocal du Pôle" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      {/* Font variables sit on <body>: tokens.css also sets --font-serif / --font-sans on :root,
          and the closer element wins whatever the stylesheet order. */}
      <body className={`${serif.variable} ${sans.variable}`}>
        {/* One voice connection and one gift story for every screen: they survive navigation. */}
        <ElfSessionProvider>{children}</ElfSessionProvider>
      </body>
    </html>
  );
}
