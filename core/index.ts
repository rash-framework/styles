import { CSS } from "./css.generated.ts";
import { rash } from "../venues/rash/index.ts";
import { arxiv } from "../venues/arxiv/index.ts";
import { cambridge } from "../venues/cambridge/index.ts";
import { ceur } from "../venues/ceur/index.ts";
import { oup } from "../venues/oup/index.ts";
import { arxivMarkup, groupByAffiliation } from "../venues/arxiv/markup.ts";
import { ceurMarkup } from "../venues/ceur/markup.ts";
import { oupMarkup } from "../venues/oup/markup.ts";
import { bylineHtml, type BylinePerson, type Group } from "./byline.ts";
import { plainMarkup } from "./plain.ts";

import type { MarkupOptions } from "./types.ts";
export type { Style, Field } from "./types.ts";
export { front, type Front, type Person } from "./front.ts";
export type { MarkupOptions, BylinePerson };
export { groupByAffiliation, bylineHtml };
export { JOURNALS, ARTICLE_TYPES } from "../venues/cambridge/index.ts";
export const BASE = CSS.base;
/** Section ids that carry no number, whatever the style (the editor marks them `data-un`; base.css keeps them out of the heading counters). */
export { UNNUMBERED } from "./markup-steps.ts";
/** Statement sections set as run-in paragraphs ("Funding. Text…"), as the Cambridge class does (the editor marks them `data-run`). Same list the compiler sends to \\Backmatter. */
export const RUN_IN = ["supplementary-material", "acknowledgments", "acknowledgements", "ethical-standard", "author-contribution", "funding", "competing-interests", "data-availability"] as const;
/** Every style, by id. A new venue is one folder plus one line here. */
export const STYLES = { rash, arxiv, cambridge, ceur, oup } as const;
/** The PDF markup a style needs beyond title and sections, as a pure DOM function (styles without one print from the plain paper). */
export const MARKUP: Partial<Record<keyof typeof STYLES, (doc: Document, o?: MarkupOptions) => string>> = { arxiv: arxivMarkup, ceur: ceurMarkup, oup: oupMarkup };
/** A style's PDF markup (what rocs prints): its own MARKUP, else the plain title-and-byline header (plain.ts). Separate from MARKUP, which also switches on the editor's printed look. */
export const pdfMarkup = (style: keyof typeof STYLES) => MARKUP[style] ?? ((doc: Document, o?: MarkupOptions) => plainMarkup(doc, o, style === "rash"));
/** The styles that set their own byline (RASH markup, see byline.ts) and how they merge authors; Writ's editor draws these from the style instead of its chips. */
export const BYLINE: Partial<Record<keyof typeof STYLES, { group?: Group; numbered?: boolean }>> = { arxiv: { group: groupByAffiliation }, ceur: { numbered: true }, oup: { numbered: true } };
/** The byline HTML of a style, for the PDF and for Writ's editor. */
export const byline = (style: keyof typeof STYLES, people: BylinePerson[], date?: string) => bylineHtml(people, BYLINE[style]?.group, date, BYLINE[style]?.numbered);

/** The rules without @page blocks: for drawing the paper on a screen sheet instead of paginating it. */
// Comments go first: one that mentions @page would otherwise swallow the rules after it.
export const withoutPage = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/@page[^{]*\{(?:[^{}]|\{[^{}]*\})*\}/g, "");
/** What the editing page loads for a style: the same CSS as the pages, minus @page, plus the style's small editor glue. */
export const screenCss = (s: { css: string; editor: string }) => withoutPage(CSS.base + "\n" + s.css) + "\n" + s.editor;
