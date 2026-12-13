# santa-elf — Le Lutin Vocal du Pôle

Talk to a Christmas elf (an AI, and it says so). It asks four questions, thinks out loud with Grok, shows a
snow globe of the gift, compares prices from authorized sources (with source and reading date) and prepares
a cart. Only the on-screen **Valider** button validates; nothing is ever paid by voice.

## Quick start

```bash
npm install
export OP_ACCOUNT=<your 1Password account>   # if you have several accounts
npm run dev:op   # secrets from the 1Password Environment "santa-elf"
```

Open http://localhost:3000 and click "Talk to me" (tabbed screens and elf in English; `NEXT_PUBLIC_ELF_LANG=fr` for a French-speaking elf). The first interface, one page in French, stays at http://localhost:3000/v1.

Without merchant keys, the catalogue uses a labelled demonstration source. See `CLAUDE.md` for the rules,
the team split and the contracts, and `src/catalog/SOURCES.md` for the catalogue sources.
