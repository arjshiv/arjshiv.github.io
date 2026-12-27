# Green ink

## Source And Intent

Adapt the print aesthetic and scroll-linked career navigation of https://evanlee.engineer/ to Arjun's first-person story. Use Arjun's own photograph, writing and interviews. The reference supplies the mechanism, never the content. Keep titles as published and link directly to the work.

## Design Tokens

```css
--paper: #f9faf4;
--ink: #193924;
--moss: #5f8647;
--marker: #9ac44b;
--blue: #5fa1cf;
--ice: #e5f1f9;
```

Use the supplied Light River grain and curved sweep behind the opening and footer. Preserve dark green under text. Alternate paper and forest ink by chapter. Reserve lime for the timeline pointer, highlights and interaction. Normal text, links and controls need 4.5:1 contrast, including on hover.

## Typography

Geist for the two-line uppercase name and prose, a book serif for roles, chapter titles and article links, Geist Mono for dates. Use stepped sizes, no tracking tricks. Keep body text at 16 to 18px.

## Layout And Rhythm

Use a centered 1120px spread and keep space clear at the right for the timeline. Use a single column and compact menu on small screens. Put the unframed, halftone portrait above the name on mobile. Keep the page readable without scripting. The four chapters run newest first and the archive keeps full titles, dates, sources and video thumbnails.

## Motion

Dots scatter near the pointer and disperse between chapters. Never gate text on animation. Use native scrolling, working hash links and a persistent pause setting. Stop all animation for reduced motion. Use explicit transitions. Do not draw particles when offscreen or hidden.

## Enforcement

Run bun run check:all against the preview before shipping. Keep the same tokens, header and footer in the archive. Inspect narrow mobile, tablet, desktop, reduced motion, keyboard and non-scripted paths. The pre-commit hook checks this file against the actual CSS.
