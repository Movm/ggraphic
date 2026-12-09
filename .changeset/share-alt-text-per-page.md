---
'@ggraphic/editor': minor
---

Give every page of a multi-page design its own alt text in the share panels (WCAG 1.1.1). The description page of the top-bar share and the sidebar share show one labelled field per page („Bildbeschreibung (Alt-Text), Seite N“), each prefilled from its page's text, with one „Bildbeschreibung im Beitragstext mitschicken“ checkbox. The copied post text and „Alle Seiten teilen“ carry each page's alt text under its page number; „Senden“ and „Diese Seite teilen“ carry the alt text of the page on screen. The host passes the pages through the new `getSharePages` prop (the editor shell does). Breaking for direct store users: `shareAltText` is now `shareAltTexts`, keyed by page id, and `setShareAltText` takes the page key.
