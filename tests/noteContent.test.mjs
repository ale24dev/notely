import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";

const { outputFiles: [bundle] } = await build({
  entryPoints: [fileURLToPath(new URL("../src/noteContent.ts", import.meta.url))],
  bundle: true,
  format: "esm",
  write: false,
});
const { extractTags, joinBody, normalizeTag, splitBody } = await import(
  "data:text/javascript;base64," + Buffer.from(bundle.text).toString("base64")
);

test("normalized Unicode tags survive a footer round trip", () => {
  const tags = ["año", "canción", "i\u0307stanbul", "का"];
  assert.deepEqual(extractTags("Nota con #AÑO #Canción #İstanbul #का"), tags);
  assert.deepEqual(extractTags(joinBody("Nota", tags)), tags);
  assert.deepEqual(splitBody(joinBody("Nota", tags)), { body: "Nota", footerTags: tags });
  assert.equal(normalizeTag("#İstanbul"), "i\u0307stanbul");
});

test("footer matching still preserves body text", () => {
  for (const body of [
    "Log\n\n#todo!!!",
    "Code\n\n```sh\n#comment",
    "Code\n\n    #comment",
    "Without separator\n#tag",
    "Log\n\n#Tag [link](url)",
    "Log\n\n#i\u0301",
    "Log\n\n#\u0307",
    "Log\n\n#a\u0307",
  ]) {
    assert.deepEqual(splitBody(body), { body, footerTags: [] });
  }
  assert.deepEqual(splitBody(joinBody("Log", ["todo", "ñandú"])), {
    body: "Log",
    footerTags: ["todo", "ñandú"],
  });
  assert.deepEqual(splitBody("#todo\n\n"), { body: "", footerTags: ["todo"] });
});
