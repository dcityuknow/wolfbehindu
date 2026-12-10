// Bundles src/gameplay/debate.ts against tiny stubs (no DOM / audio) so tests/debate-sync/sim.mjs can run two "machines" in Node.
import path from "path";
import { fileURLToPath } from "url";
import { build } from "esbuild";
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.resolve(here, "../..");
const alias = { "../i18n": "i18n", "../config": "config", "../audio": "audio", "../meetVoice": "meetVoice", "../ui/meetStage": "meetStage" };
await build({
  entryPoints: [path.join(root, "src/gameplay/debate.ts")], bundle: true, format: "esm", platform: "node", outfile: path.join(here, "debate.bundle.mjs"), logLevel: "error",
  plugins: [{ name: "stub", setup(b) { b.onResolve({ filter: /^\.\.\/(i18n|config|audio|meetVoice|ui\/meetStage)$/ }, (a) => ({ path: path.join(here, "stubs", alias[a.path] + ".mjs") })); } }],
});
