// The PDF markup of a style with no markup.ts of its own (rash, cambridge): title, subtitle, byline and keywords above the RASH body, in the
// .p-title / .p-author / .p-aff classes base.css and those styles draw. The same header Writ's preview builds. DOM-only; the caller supplies the math typesetter.
import { front } from "./front.ts";
import { esc, typeset } from "./markup-steps.ts";
import type { MarkupOptions } from "../venues/arxiv/markup.ts";

const SUBTITLE = " -- "; // RASH puts the subtitle in <title> after this separator

export function plainMarkup(doc: Document, { math }: MarkupOptions = {}, orcidBadge = false): string {
  const f = front(doc), [title, ...sub] = f.title.split(SUBTITLE), subtitle = sub.join(SUBTITLE).trim();
  typeset(doc, math);
  const orgs = [...new Set(f.authors.flatMap((a) => a.affiliations))];
  const span = (cls: string, text: string, data: Record<string, string>) => `<span class="${cls}"${Object.entries(data).map(([k, v]) => ` data-${k}="${esc(v)}"`).join("")}>${esc(text)}</span>`;
  const people = f.authors.map((a, i) => {
    const refs = [...a.affiliations.map((x) => orgs.indexOf(x) + 1), ...(a.corresponding ? ["*"] : [])].join(",");
    return (i ? ", " : "") + span("p-author", a.name, refs ? { refs } : {}) + (orcidBadge && a.orcid ? '<span class="orcid">iD</span>' : "");
  });
  const contacts = f.authors.filter((a) => a.corresponding), emails = f.authors.filter((a) => a.email).map((a) => a.email + (a.orcid ? ` (ORCID ${a.orcid})` : ""));
  const notes = [...orgs.map((o, i) => span("p-aff", "", { refs: String(i + 1), text: o })),
    contacts.length ? span("p-aff", "", { refs: "*", note: "", text: `Corresponding author${contacts.length > 1 ? "s" : ""}: ${contacts.map((a) => a.name).join(", ")}` }) : "",
    emails.length ? span("p-aff", "", { refs: "", note: "", text: emails.join(", ") }) : ""];
  const short = f.authors.length ? ` data-short="${esc(f.authors[0].name + (f.authors.length > 1 ? " et al." : ""))}"` : ""; // a style's running head
  return `<div class="paper-pdf"><h1 class="p-title">${esc(title.trim() || "Untitled")}</h1>${subtitle ? `<p class="p-subtitle">${esc(subtitle)}</p>` : ""}`
    + (f.authors.length ? `<p class="p-authors"${short}>${people.join("")}${notes.join("")}</p>` : "")
    + (f.keywords.length ? `<p class="p-keywords">${esc(f.keywords.join(", "))}</p>` : "")
    + `${doc.body.innerHTML}</div>`;
}
