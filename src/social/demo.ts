import { pathToFileURL } from "node:url";
import {
  findAuthorizedProfiles,
  previewAuthorizedProfile,
  previewHandle,
  skipEnrichment,
  SocialError,
  suggestInterests,
} from "./index.ts";
import type { ProfilePreview } from "./types.ts";
import type { AuthorizedProfile } from "./types.ts";

const sampleAuthorizedProfiles: AuthorizedProfile[] = [
  {
    prenom: "Camille",
    nom: "Martin",
    display_name: "Camille Martin",
    handle: "camille_hike",
    description: "Randonnées, thé et librairies.",
  },
  {
    prenom: "Camille",
    nom: "Martin",
    display_name: "Camille M.",
    handle: "camille_reads",
    description: "Romans policiers et jazz.",
  },
  {
    prenom: "Luc",
    nom: "Bernard",
    display_name: "Luc Bernard",
    handle: "luc_b",
    description: "Vélo le dimanche.",
  },
];

const invokedDirectly =
  process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;

if (invokedDirectly) {
  try {
    await runDemo();
  } catch (error) {
    if (error instanceof SocialError) {
      console.log(JSON.stringify({ status: "error", code: error.code, message: error.message }));
      process.exit(1);
    }
    throw error;
  }
}

async function runDemo(): Promise<void> {
  const prenom = readFlag("--prenom");
  const nom = readFlag("--nom");
  const handle = readFlag("--handle");
  if (process.argv.includes("--skip") || (!prenom && !nom && !handle)) {
    console.log(JSON.stringify(skipEnrichment()));
  } else if (prenom && nom && !handle) {
    console.log(
      JSON.stringify(
        {
          status: "select_profile",
          profiles: findAuthorizedProfiles({ prenom, nom }, sampleAuthorizedProfiles),
        },
        null,
        2,
      ),
    );
  } else if (handle) {
    const choices = findAuthorizedProfiles(
      { prenom: prenom ?? "", nom: nom ?? "" },
      sampleAuthorizedProfiles,
    );
    const choice = choices.find((item) => item.handle.toLowerCase() === handle.replace(/^@/, "").toLowerCase());
    let preview: ProfilePreview;
    if (choice) {
      preview = previewAuthorizedProfile(choice, sampleAuthorizedProfiles, true);
    } else {
      const lookedUp = await previewHandle({
        permission: true,
        handleOrUrl: handle,
        mock: process.argv.includes("--mock"),
        debug: process.argv.includes("--debug"),
      });
      if (lookedUp.debug) console.error(JSON.stringify(lookedUp.debug, null, 2));
      if (lookedUp.status === "unavailable") {
        console.log(JSON.stringify({ status: "unavailable", handle: lookedUp.handle, profile_url: lookedUp.profile_url }, null, 2));
        return;
      }
      preview = lookedUp.preview;
    }
    console.log(JSON.stringify({ status: "confirm_profile", preview }, null, 2));
    if (process.argv.includes("--confirm")) {
      const interets = await suggestInterests({
        permission: true,
        confirmed: true,
        preview,
      });
      console.log(JSON.stringify({ status: "suggestions", interets }, null, 2));
    }
  }
}

function readFlag(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  const value = index >= 0 ? process.argv[index + 1] : undefined;
  return value && !value.startsWith("--") ? value : undefined;
}
