import { build } from "esbuild";
await build({ entryPoints: ["tools/preview/preview.ts"], bundle: true, format: "iife", outfile: "/home/claude/prev/preview.js", sourcemap: false, logLevel: "warning", nodePaths: ["/home/claude/prev/node_modules"] });
