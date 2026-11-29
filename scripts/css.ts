import { readdirSync, readFileSync } from "node:fs";

/** Every .css of the styles, keyed as CSS is: core/base.css -> "base", venues/arxiv/style.css -> "arxiv/style". latex/ is third-party and skipped. */
export function readCss(): Record<string, string> {
  const css: Record<string, string> = {};
  for (const dir of ["core", "venues"]) {
    const root = new URL(`../${dir}/`, import.meta.url);
    for (const f of readdirSync(root, { recursive: true, encoding: "utf8" }).sort())
      if (f.endsWith(".css") && !f.split("/").includes("latex")) css[f.replace(/\.css$/, "")] = readFileSync(new URL(f, root), "utf8");
  }
  return css;
}
