import type { ReactNode } from "react";
import "@/ui/tokens.css";
import "@/ui/images.css";
import "@/ui/base.css";
import "@/ui/components.css";
import "@/ui/screens.css";

export const metadata = { title: "Le Lutin Vocal du Pôle" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
