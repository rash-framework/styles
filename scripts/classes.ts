// Downloads each venue's third-party LaTeX class and official sample (not in git: copyright) into venues/<id>/latex/,
// as listed in venues/<id>/latex/download.json: { to, url, path? (the member, when url is a zip), sha256 }.
// `pnpm classes [id ...]`: those venues, or every one. Files already there with the right sha256 are skipped.
// `pnpm classes --check`: download everything and verify the sha256s, write nothing (CI: has an upstream file changed?).
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

type Entry = { to: string; url: string; path?: string; sha256: string };
const venues = fileURLToPath(new URL("../venues/", import.meta.url));
const args = process.argv.slice(2);
const check = args.includes("--check");
const all = readdirSync(venues).filter((v) => existsSync(join(venues, v, "latex/download.json")));
const wanted = args.filter((a) => a !== "--check");
const unknown = wanted.filter((v) => !all.includes(v));
if (unknown.length) {
  console.error(`no latex/download.json for: ${unknown.join(", ")} (there is one for: ${all.join(", ")})`);
  process.exit(1);
}

const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const tmp = mkdtempSync(join(tmpdir(), "styles-classes-"));
const got = new Map<string, string>(); // url -> local file, so a zip is downloaded once
const download = async (url: string) => {
  if (!got.has(url)) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
    const file = join(tmp, String(got.size));
    writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    got.set(url, file);
  }
  return got.get(url)!;
};

let bad = 0;
try {
  for (const v of wanted.length ? wanted : all) {
    const dir = join(venues, v, "latex");
    for (const e of JSON.parse(readFileSync(join(dir, "download.json"), "utf8")) as Entry[]) {
      const dest = join(dir, e.to);
      if (!check && existsSync(dest) && sha(readFileSync(dest)) === e.sha256) continue;
      const file = await download(e.url);
      // Node has no unzip; `unzip -p` writes the member to stdout
      const body = e.path ? execFileSync("unzip", ["-p", file, e.path], { maxBuffer: 1 << 28 }) : readFileSync(file);
      const hash = sha(body);
      if (hash !== e.sha256) {
        console.error(`${v}/latex/${e.to}: sha256 ${hash}, expected ${e.sha256}\n  from ${e.url}${e.path ? ` (${e.path})` : ""}`);
        bad++;
        continue;
      }
      if (!check) {
        mkdirSync(dirname(dest), { recursive: true });
        writeFileSync(dest, body);
      }
      console.log(`${check ? "ok " : "got"} ${v}/latex/${e.to}`);
    }
  }
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
process.exit(bad ? 1 : 0);
