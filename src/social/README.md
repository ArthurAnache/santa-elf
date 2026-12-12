# Social profile enrichment

Optional step before gift recommendations. It does not import or modify the recommendation engine. Instagram is not supported.

The module only offers X profiles that an owner has already shared with the application. A direct handle or profile URL is the other entry. Nothing is selected automatically, and no profile text is invented. Interest extraction runs only after the user confirms the displayed profile.

Run it on the server. `XAI_API_KEY` stays in the environment (1Password `op run` is enough). `GROK_MODEL` overrides the default `grok-4.7`. `SOCIAL_TIMEOUT_MS` overrides the 30 second X call timeout.

## Frontend flow

```ts
import {
  applyApprovedInterests,
  findAuthorizedProfiles,
  previewAuthorizedProfile,
  previewHandle,
  skipEnrichment,
  suggestInterests,
} from "../social/index.ts";

// The backend loads this list. Owners already authorized these profiles.
const authorized = await loadAuthorizedProfiles();

// 1. Skip leaves centres_interet unchanged.
if (userSkipped) {
  skipEnrichment();
  return recipient;
}

// 2a. First name + last name. Render every result. Do not pick profiles[0].
const profiles = findAuthorizedProfiles({ prenom, nom }, authorized);
// Each item has display_name (when available), handle, profile_url, description (when available).

// The user clicks one row, then confirms that same object.
const preview = previewAuthorizedProfile(selected, authorized, permission === true);

// 2b. Alternative: handle or https://x.com/handle URL.
const lookedUp = await previewHandle({ permission: true, handleOrUrl });
if (lookedUp.status === "unavailable") return recipient;
const previewFromUrl = lookedUp.preview;

// 3. Show the preview. Continue only after an explicit confirm control.
const suggestions = await suggestInterests({
  permission: true,
  confirmed: true,
  preview,
});

// 4. The user checks the suggestions to keep.
recipient.centres_interet = applyApprovedInterests(
  recipient.centres_interet,
  suggestions,
  labelsTheUserChecked,
);
```

`suggestInterests` refuses to run when `confirmed` is not `true` or when the preview was edited after display. Suggestions are limited to hobbies, sports, books, music, and travel, and each one keeps the public post URL it came from. Unchecked labels are not added.

A direct lookup calls the official xAI `x_search` tool, restricted to that public handle. The preview includes `citations` only when the response contains those public URLs. A display name or description is kept only alongside those citations, or when it is copied from a profile object in the tool result. If X search returns neither, the status is `unavailable`. A missing API key is an error, not an empty profile.

`--debug` prints the response structure to stderr: tool-call counts, output item types, and citation URLs. Credentials and encrypted reasoning are omitted.

## Demo

From this directory:

```bash
npm test
node demo.ts --skip
node demo.ts --prenom Camille --nom Martin
node demo.ts --prenom Camille --nom Martin --handle camille_reads
npm run demo -- --handle "@elonmusk" --debug
```

The name list is local sample data. A direct handle calls X and needs `XAI_API_KEY`. `--debug` shows whether `x_search` ran and which citation URLs came back.
