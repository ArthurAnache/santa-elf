import { redirect } from "next/navigation";

// The app opens on member D's tabbed screens. The first interface (one page, in French) stays at /v1.
export default function Home() {
  redirect("/ecrans/accueil");
}
