import type { ReactNode } from "react";

export const metadata = { title: "Le Lutin Vocal du Pôle" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body style={{ background: "#0b1d33", color: "#f4f8ff", fontFamily: "system-ui, sans-serif" }}>{children}</body>
    </html>
  );
}
