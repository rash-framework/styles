// The arxiv style's PDF markup: the `.paper-pdf` box that style.css expects, built from a RASH document, plus what the PRIMEarxiv class does to links, footnotes, formulas and tables.
// DOM-only (a browser Document or linkedom's); the caller supplies the math typesetter. It rewrites `doc` in place: pass a document you are done with.
// shortcut: Writ's editor builds this markup itself (apps/web/components/adapters); the two meet in step 3, when the Preview calls this function.
import { front } from "../../core/front.ts";
import { bylineHtml } from "../../core/byline.ts";
import { esc, footnotes, linkKinds, typeset, natbib } from "../../core/markup-steps.ts";

/**
 * Numbers as LaTeX prints them: each figure's caption gets its label (`data-label`, "Table 2"), a citation its number, and a link with no text, as upstream RASH writes
 * a citation or a cross-reference (rash.js fills it in a browser), gets what \\cite or \\ref would print: "[n]", "2.1", "3".
 * Run after footnotes(), which has replaced the links to notes.
 */
function numberRefs(doc: Document) {
  const num = new Map<string, string>();
  doc.querySelectorAll('[role="doc-biblioentry"][id]').forEach((e, i) => num.set(e.id, `[${i + 1}]`));
  const sec = (s: Element): string => {
    const up = s.parentElement?.closest("section"), sibs = [...(s.parentElement?.children ?? [])].filter((c) => c.localName === "section" && c.getAttribute("role") === s.getAttribute("role"));
    const n = s.getAttribute("role") === "doc-appendix" ? String.fromCharCode(64 + sibs.indexOf(s) + 1) : String(sibs.indexOf(s) + 1);
    return up && !up.hasAttribute("role") || up?.getAttribute("role") === "doc-appendix" ? `${sec(up)}.${n}` : n;
  };
  doc.querySelectorAll('section[id]:not([role]), section[id][role="doc-appendix"]').forEach((s) => num.set(s.id, sec(s)));
  const count: Record<string, number> = {};
  doc.querySelectorAll("figure").forEach((f) => {
    const kind = f.querySelector(":scope > table") ? "Table" : f.querySelector(":scope > pre") ? "Listing" : !f.querySelector("figcaption") && f.querySelector('[role="math"]') ? "" : "Figure";
    const n = String((count[kind] = (count[kind] ?? 0) + 1));
    if (kind) f.querySelector("figcaption")?.setAttribute("data-label", `${kind} ${n}`);
    if (f.id) num.set(f.id, kind ? n : `(${n})`);
  });
  // a citation is numbered whatever its text ("Liang et al., 2025" from an author-year source): \\cite prints the number
  const bib = new Set([...doc.querySelectorAll('[role="doc-biblioentry"][id]')].map((e) => e.id));
  doc.querySelectorAll('a[href^="#"]').forEach((a) => { const id = a.getAttribute("href")!.slice(1), n = num.get(id); if (n && (bib.has(id) || (!(a.textContent ?? "").trim() && !a.children.length))) a.textContent = n; });
}

/** TeX sets extra space after a sentence-ending . ? ! : (space factor 3000 or 2000), but not when an uppercase letter comes before it ("A. Smith"). */
function spaceAfterSentences(doc: Document) {
  const walk = (node: Node) => {
    for (const c of [...node.childNodes]) {
      if (c.nodeType === 1 && !(c as Element).matches('code, pre, [role="math"], a.p-url')) walk(c);
      else if (c.nodeType === 3 && /[a-z0-9)\]"'”’][.?!:](?: |$)/.test(c.textContent ?? "")) {
        const parts = (c.textContent ?? "").split(/(?<=[a-z0-9)\]"'”’][.?!:]) (?=\S|$)/);
        c.replaceWith(...parts.flatMap((t, i) => (i ? [Object.assign(doc.createElement("span"), { className: "p-ss", textContent: " " }), t] : [t])));
      }
    }
  };
  doc.querySelectorAll("p, li, figcaption").forEach((e) => { if (!e.parentElement?.closest("p, li, figcaption")) walk(e); });
}

export type MarkupOptions = {
  /** TeX source to HTML (KaTeX in the PDF export). Writ has no typesetter yet: without one the TeX source stays as text. */
  math?: (tex: string, display: boolean) => string;
};

/**
 * arXiv sets authors side by side: those linked to the same affiliations share one block, in order of first appearance. (Other styles number affiliations instead.)
 * A RASH document says which authors share by organisation id (the official sample puts identical placeholder text under different ids, and they stay apart);
 * Writ's own authors, read from the editor, have no ids and share by text (Writ writes one organisation per distinct text).
 */
export function groupByAffiliation<T extends { affiliations: string[]; affIds?: string }>(people: T[]): T[][] {
  const groups = new Map<string, T[]>();
  people.forEach((a, i) => { const k = (a.affIds ?? a.affiliations.join("\n")) || `#${i}`; groups.set(k, [...(groups.get(k) ?? []), a]); });
  return [...groups.values()];
}

export function arxivMarkup(doc: Document, { math }: MarkupOptions = {}): string {
  const f = front(doc);

  const bib = footnotes(doc);
  numberRefs(doc);
  // "Section 2": only the number is the link in the class.
  doc.querySelectorAll("a[href^='#']").forEach((a) => { const m = /^([A-Za-z]+)\s+(\S+)$/.exec(a.textContent ?? ""); if (m && !bib.has(a.getAttribute("href")!.slice(1))) { a.textContent = m[2]; a.before(`${m[1]} `); } });
  linkKinds(doc, bib);
  // \url, when the text is the address (toLaTeX's rule; else \href, in the text face): typewriter, and it may break after these characters (url.sty's \UrlBreaks).
  doc.querySelectorAll("a.p-url").forEach((a) => { const h = a.getAttribute("href")!; if (a.textContent === h && !/[%#&]/.test(h)) { a.classList.add("p-bare"); a.innerHTML = esc(h).replace(/[/.?=_]/g, "$&<wbr>"); } });
  // Table columns as toLaTeX sets them: a table whose text is wider than the line wraps its columns longer than 20 characters, sharing the width (tabularx X); the others keep their natural width.
  // shortcut: the same character-count guess as toLaTeX (engine/src/latex.ts); change both together.
  doc.querySelectorAll("figure > table").forEach((t) => {
    const rows = [...t.querySelectorAll("tr")].map((r) => [...r.children].filter((c) => /^t[dh]$/.test(c.localName)));
    const len: number[] = [];
    rows.forEach((r) => { let at = 0; r.forEach((c) => { const n = +(c.getAttribute("colspan") ?? 1) || 1; if (n === 1) len[at] = Math.max(len[at] ?? 0, (c.textContent ?? "").replace(/\s+/g, " ").trim().length); at += n; }); });
    const wrap = len.reduce((a, b) => a + b, 0) > 100 ? len.map((n) => n > 20) : [], nx = wrap.filter(Boolean).length;
    if (!nx) return;
    t.setAttribute("style", "width: 100%; table-layout: auto"); // auto: an l column (1%, nowrap) grows to its text; base.css fixes the layout of sized cells
    rows.forEach((r) => { let at = 0; r.forEach((c) => { if ((+(c.getAttribute("colspan") ?? 1) || 1) === 1) c.setAttribute("style", wrap[at] ? `width: ${100 / nx}%` : "width: 1%; white-space: nowrap"); at += +(c.getAttribute("colspan") ?? 1) || 1; }); });
  });
  spaceAfterSentences(doc);
  // \sc also sets the abstract's heading: real small capitals (the style's .p-sc), not the 0.7 CSS small-caps would synthesize.
  const abs = doc.querySelector('section[role="doc-abstract"] > h1');
  if (abs?.children.length === 0) abs.innerHTML = esc(abs.textContent ?? "").replace(/[a-z]+/g, '<span class="p-sc">$&</span>');
  typeset(doc, math);
  let body = natbib(doc);

  // RASH puts the subtitle in <title> after " -- "; the class sets it on its own line, \large (as toLaTeX does).
  const [title, ...sub] = (f.title || "Untitled").split(" -- ");
  const sc = (t: string) => esc(t.trim()).replace(/[a-z]+/g, '<span class="p-sc">$&</span>');
  // Title footnote, "Label: text" as in the class (label italic underlined, text bold).
  const m = /^([^:]+):\s*(.*)$/.exec(f.cite);
  const note = !f.cite ? "" : `<span class="p-foot">${m ? `<i><u>${esc(m[1])}</u></i>: <b>${esc(m[2])}</b>` : esc(f.cite)}</span>`;
  const kw = f.keywords.length ? `<p class="p-keywords">${f.keywords.map(esc).join(" · ")}</p>` : "";
  body = /role="doc-abstract"/.test(body) ? body.replace(/(<section[^>]*role="doc-abstract"[\s\S]*?<\/section>)/, `$1${kw}`) : kw + body; // keywords follow the abstract
  // \sc: the lowercase letters are set as small capitals (the style's .p-sc), since CSS small-caps would synthesize them too small.
  return `<div class="paper-pdf"><h1 class="p-title">${sc(title)}${sub.length ? `<span class="p-title-sub">${sc(sub.join(" -- "))}</span>` : ""}${note}</h1>${f.authors.length ? `<div class="p-authors">${bylineHtml(f.authors, groupByAffiliation)}</div>` : ""}${body}</div>`;
}
