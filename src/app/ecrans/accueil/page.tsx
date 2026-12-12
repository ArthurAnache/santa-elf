// Home screen: full-bleed night scene, title, "Parle-moi" and the elf.
// The photo is preloaded (priority) with a srcset; a pre-blurred copy (--bg-home-blur) fills the
// rest of the screen behind a night gradient that keeps the text readable.

import Image from "next/image";
import heroNightCabin from "@/assets/images/hero-night-cabin.webp";
import { Elf } from "@/ui/Elf";
import { TransitionLink } from "@/ui/transitions";

export default function HomeScreen() {
  return (
    <>
      <div className="scene scene--home" aria-hidden="true">
        <div className="scene__photo">
          <Image src={heroNightCabin} alt="" fill priority sizes="(max-width: 720px) 100vw, 55vh" />
        </div>
      </div>
      <main className="screen home">
        <div className="home__hero">
          <div className="home__text ui-rise">
            <span className="eyebrow">Atelier du Pôle Nord</span>
            <h1>Le Lutin Vocal du Pôle</h1>
            <p className="screen__lead">
              Raconte-moi pour qui tu cherches un cadeau. Je pose quelques questions, je réfléchis à voix haute et je
              prépare un panier.
            </p>
            <div className="row">
              <TransitionLink href="/ecrans/conversation" className="btn btn--primary home__cta">
                Parle-moi
              </TransitionLink>
            </div>
            <p className="home__note">
              Le lutin est une intelligence artificielle. Il ne paie jamais : seul le bouton « Valider » confirme un
              panier, et tu termines l'achat chez le marchand.
            </p>
          </div>
          <div className="home__elf">
            <Elf pose="repos" size={260} title="Le lutin, qui t'attend" />
          </div>
        </div>
      </main>
    </>
  );
}
