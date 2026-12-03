import { test } from "node:test";
import assert from "node:assert/strict";
import { readCss } from "../scripts/css.ts";
import { CSS } from "../core/css.generated.ts";
import { STYLES } from "../core/index.ts";
import { scoped } from "../core/scope.ts";

test("css.generated.ts is current: run `pnpm --filter @rash-framework/styles build` after editing a .css", () => {
  assert.deepEqual(CSS, readCss());
});

test("every style has pages, a page geometry and unique field ids", () => {
  for (const s of Object.values(STYLES)) {
    assert.ok(s.css.includes("@page") && s.page.size[0] > 0 && s.page.margins.length === 4, s.id);
    assert.equal(new Set(s.fields.map((f) => f.id)).size, s.fields.length, s.id);
    for (const f of s.fields) assert.ok(f.type !== "enum" || f.options?.length, `${s.id}.${f.id}`);
  }
});

test("scoped() binds bare selectors to the paper box and leaves @page and moved footnotes alone", () => {
  const out = scoped("@page { margin: 1in; @top-right { content: none; } } :scope { font: 10pt serif; } p, a:is(.x, .y) { margin: 0; } .pagedjs_footnote_content .p-foot { font-size: 8pt; }");
  assert.ok(out.includes("@page { margin: 1in; @top-right { content: none; } }"));
  assert.ok(out.includes(".paper-pdf { font: 10pt serif; }"));
  assert.ok(out.includes(".paper-pdf p, .paper-pdf a:is(.x, .y) { margin: 0; }"));
  assert.ok(out.includes("\n.pagedjs_footnote_content .p-foot {"));
  assert.ok(!/\.paper-pdf \.pagedjs/.test(out));
});
