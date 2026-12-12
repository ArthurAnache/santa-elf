import assert from "node:assert/strict";
import test from "node:test";
import {
  applyApprovedInterests,
  findAuthorizedProfiles,
  previewAuthorizedProfile,
  previewHandle,
  skipEnrichment,
  SocialError,
  suggestInterests,
} from "../index.ts";
import type { AuthorizedProfile, XSearchClient } from "../types.ts";

const POST = "https://x.com/camille_reads/status/42";

const authorized: AuthorizedProfile[] = [
  {
    prenom: "Camille",
    nom: "Martin",
    display_name: "Camille Martin",
    handle: "@camille_hike",
    description: "Randonnées et thé.",
  },
  {
    prenom: "Camille",
    nom: "Martin",
    display_name: "Camille M.",
    handle: "camille_reads",
    description: "Romans et jazz.",
  },
  {
    prenom: "Luc",
    nom: "Bernard",
    display_name: "Luc Bernard",
    handle: "luc_b",
    description: "Son salaire et son adresse.",
  },
];

test("skip does not look anyone up", () => {
  assert.deepEqual(skipEnrichment(), { status: "skipped" });
});

test("name search returns every authorized match and never a chosen profile", () => {
  const matches = findAuthorizedProfiles({ prenom: "camille", nom: "Martin" }, authorized);
  assert.equal(matches.length, 2);
  assert.deepEqual(
    matches.map((item) => item.handle),
    ["camille_hike", "camille_reads"],
  );
  assert.equal(matches[0]?.profile_url, "https://x.com/camille_hike");
  assert.equal(matches[0]?.description, "Randonnées et thé.");
  assert.equal("selected" in matches, false);
  assert.deepEqual(findAuthorizedProfiles({ prenom: "Inès", nom: "Martin" }, authorized), []);
  assert.equal(
    findAuthorizedProfiles({ prenom: "Luc", nom: "Bernard" }, authorized)[0]?.description,
    undefined,
  );
});

test("an unknown or unconfirmed profile cannot be analyzed", async () => {
  const calls: string[] = [];
  const client: XSearchClient = {
    async search() {
      calls.push("called");
      return {};
    },
  };
  assert.throws(
    () => previewAuthorizedProfile(emptyChoice(), authorized, false),
    (error: unknown) => error instanceof SocialError && error.code === "permission_required",
  );
  const choice = findAuthorizedProfiles({ prenom: "Ada", nom: "Lovelace" }, authorized);
  assert.equal(choice.length, 0);
  assert.throws(
    () =>
      previewAuthorizedProfile(
        {
          display_name: "Ada Lovelace",
          handle: "ada",
          profile_url: "https://x.com/ada",
          description: "Invented bio",
        },
        authorized,
        true,
      ),
    (error: unknown) => error instanceof SocialError && error.code === "not_authorized",
  );
  const preview = previewAuthorizedProfile(
    findAuthorizedProfiles({ prenom: "Camille", nom: "Martin" }, authorized)[1]!,
    authorized,
    true,
  );
  await assert.rejects(
    () => suggestInterests({ permission: true, confirmed: false, preview, client }),
    (error: unknown) => error instanceof SocialError && error.code === "confirmation_required",
  );
  assert.deepEqual(calls, []);
});

test("direct handle preview keeps only cited public fields", async () => {
  const client: XSearchClient = {
    async search() {
      return {
        output: [
          {
            type: "custom_tool_call",
            name: "x_user_search",
            users: [{ username: "camille_reads", name: "Camille M.", description: "Romans et jazz." }],
          },
          {
            type: "message",
            content: [
              {
                type: "output_text",
                text: "Biographie inventée : collectionne les montres de luxe.",
                annotations: [{ type: "url_citation", url: POST }],
              },
            ],
          },
        ],
      };
    },
  };
  const result = await previewHandle({
    permission: true,
    handleOrUrl: "https://x.com/camille_reads",
    client,
  });
  assert.equal(result.status, "preview");
  if (result.status !== "preview") return;
  assert.equal(result.preview.handle, "camille_reads");
  assert.equal(result.preview.profile_url, "https://x.com/camille_reads");
  assert.equal(result.preview.display_name, "Camille M.");
  assert.equal(result.preview.description, "Romans et jazz.");
  assert.deepEqual(result.preview.citations, [{ url: POST }]);
  assert.equal(JSON.stringify(result).includes("montres"), false);
  await assert.rejects(
    () => previewHandle({ permission: true, handleOrUrl: "https://x.com/camille_reads/status/1", client }),
    (error: unknown) => error instanceof SocialError && error.code === "invalid_handle",
  );

  const empty = await previewHandle({
    permission: true,
    handleOrUrl: "@inconnu",
    client: { async search() { return { output_text: "Camille adore le jazz." }; } },
  });
  assert.equal(empty.status, "unavailable");
});

test("interests require confirmation and a real citation", async () => {
  const client: XSearchClient = {
    async search(_handle, purpose) {
      assert.equal(purpose, "interests");
      return {
        output_text: JSON.stringify({
          interets: [
            { label: "romans policiers", categorie: "livre", preuve_url: POST },
            { label: "jazz", categorie: "musique", preuve_url: "https://x.com/someone_else/status/9" },
            { label: "parti politique", categorie: "loisir", preuve_url: POST },
            { label: "randonnée", categorie: "sport", preuve_url: "https://example.com/fake" },
          ],
        }),
        output: [
          {
            type: "message",
            content: [{ type: "output_text", text: "{}", annotations: [{ type: "url_citation", url: POST }] }],
          },
        ],
      };
    },
  };
  const preview = previewAuthorizedProfile(
    findAuthorizedProfiles({ prenom: "Camille", nom: "Martin" }, authorized)[1]!,
    authorized,
    true,
  );
  const suggestions = await suggestInterests({
    permission: true,
    confirmed: true,
    preview,
    client,
  });
  assert.deepEqual(suggestions, [
    { label: "romans policiers", categorie: "livre", preuve_url: POST },
  ]);
  assert.deepEqual(
    applyApprovedInterests(["thé"], suggestions, ["romans policiers", "jazz", "parti politique"]),
    ["thé", "romans policiers"],
  );
});

test("an answer without citations is unavailable, and debug hides credentials", async () => {
  const secret = "xai-secretvalue123456";
  const result = await previewHandle({
    permission: true,
    handleOrUrl: "@elonmusk",
    debug: true,
    client: {
      async search() {
        return {
          api_key: secret,
          output_text: JSON.stringify({
            display_name: "Elon Musk",
            description: "Biographie inventée sans source.",
          }),
          output: [{ type: "message", content: [{ type: "output_text", text: "pas de citation" }] }],
          usage: { server_side_tool_usage_details: { x_search_calls: 0, x_posts_fetched: 0, x_users_fetched: 0 } },
        };
      },
    },
  });
  assert.equal(result.status, "unavailable");
  assert.equal(JSON.stringify(result).includes(secret), false);
  assert.equal(result.debug?.x_search_calls, 0);

  const cited = await previewHandle({
    permission: true,
    handleOrUrl: "@elonmusk",
    client: {
      async search() {
        return {
          citations: [POST.replace("camille_reads", "elonmusk"), "https://example.com/not-x"],
          output_text: JSON.stringify({
            display_name: "Elon Musk",
            description: "Comptes publics sur l'espace et les voitures.",
            posts: [
              { text: "Starship update", url: POST.replace("camille_reads", "elonmusk") },
              { text: "hors sujet", url: "https://x.com/other/status/9" },
            ],
          }),
          output: [{ type: "custom_tool_call", name: "x_keyword_search", status: "completed" }],
          usage: { server_side_tool_usage_details: { x_search_calls: 1, x_posts_fetched: 2, x_users_fetched: 1 } },
        };
      },
    },
  });
  assert.equal(cited.status, "preview");
  if (cited.status !== "preview") return;
  assert.equal(cited.preview.display_name, "Elon Musk");
  assert.equal(cited.preview.description, "Comptes publics sur l'espace et les voitures.");
  assert.deepEqual(cited.preview.citations, [
    { url: "https://x.com/elonmusk/status/42", text: "Starship update" },
  ]);
});

function emptyChoice() {
  return {
    handle: "camille_reads",
    profile_url: "https://x.com/camille_reads",
  };
}
