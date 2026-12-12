// Home screen: title, "Parle-moi", animated elf on the snow.

import Link from "next/link";
import { Elf } from "@/ui/Elf";

export default function HomeScreen() {
  return (
    <main className="screen home">
      <div className="home__hero">
        <div className="home__elf ui-rise">
          <Elf pose="repos" size={260} title="Le lutin, qui t'attend" />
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
