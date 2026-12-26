// Run from the repository root. Render at fixture time, without network access.
import { readFile, mkdir, writeFile } from "node:fs/promises";
import worker from "../_worker.js";

await mkdir("../preview", { recursive: true });
for (const slug of ["fortum", "vihrea-alyenergia", "oomi", "helen", "aalto-energia"]) {
  const data = JSON.parse(await readFile("tests/fixtures/fi-suppliers/" + slug + ".json", "utf8"));
  Date.now = () => Date.parse(data.computed_at);
  globalThis.caches = { default: { match: async () => Response.json(data) } };
  globalThis.fetch = () => {
    throw Error("Unexpected network request");
  };
  const page = await worker.fetch(new Request("https://elecz.com/fi/sahkoyhtiot/" + slug + "/"), {}, {});
  if (!page.ok) throw Error(slug + " failed");
  await writeFile("../preview/" + slug + ".html", await page.text());
}
