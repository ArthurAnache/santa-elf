// Home screen: title, "Parle-moi", animated elf on the snow.

import Image from "next/image";
import Link from "next/link";
import heroNightCabin from "@/assets/images/hero-night-cabin.webp";
import { Elf } from "@/ui/Elf";

export default function HomeScreen() {
  return (
    <main className="screen home">
      <div className="home__hero">
        <div className="home__art ui-rise">
          <Image src={heroNightCabin} alt="" fill priority sizes="(max-width: 720px) 100vw, 320px" className="home__bg" />
          <div className="home__elf">
            <Elf pose="repos" size={200} title="Le lutin, qui t'attend" />
          </div>
        </div>
        <div className="home__text ui-rise">
          <span className="eyebrow">Atelier du Pôle Nord</span>
          <h1>Le Lutin Vocal du Pôle</h1>
          <p className="screen__lead">
            Raconte-moi pour qui tu cherches un cadeau. Je pose quelques questions, je réfléchis à voix haute et je
            prépare un panier.
          </p>
          <div className="row">
            <Link href="/ecrans/conversation" className="btn btn--primary home__cta">
              Parle-moi
            </Link>
          </div>
          <p className="home__note">
            Le lutin est une intelligence artificielle. Il ne paie jamais : seul le bouton « Valider » confirme un
            panier, et tu termines l'achat chez le marchand.
          </p>
        </div>
      </div>
    </main>
  );
}
