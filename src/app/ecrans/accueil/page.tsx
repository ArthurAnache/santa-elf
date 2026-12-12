// Home screen: full-bleed night scene, title, "Talk to me" and the elf.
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
            <span className="eyebrow">North Pole Workshop</span>
            <h1>The North Pole Voice Elf</h1>
            <p className="screen__lead">
              Tell me who you're looking for a gift for. I ask a few questions, think out loud and get a cart
              ready.
            </p>
            <div className="row">
              <TransitionLink href="/ecrans/conversation" className="btn btn--primary home__cta">
                Talk to me
              </TransitionLink>
            </div>
            <p className="home__note">
              The elf is an artificial intelligence. It never pays: only the “Confirm” button confirms a cart, and
              you finish the purchase on the merchant's site.
            </p>
          </div>
          <div className="home__elf">
            <Elf pose="repos" size={260} title="The elf, waiting for you" />
          </div>
        </div>
      </main>
    </>
  );
}
