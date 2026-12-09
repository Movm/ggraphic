---
'@ggraphic/editor': patch
---

Vector PDF: text that a picture shows keeps its words in three more places, and outlined text is read once. An SVG picture with `<text>` in it (a chart), drawn as shapes or as one picture, is a `/P` with its visible text as `/ActualText` instead of an `/Artifact`; `<title>`, `<desc>` and hidden text are left out. A foreign SVG with text, which the stage draws, keeps that text on its island. An element recorded as one island because of a filter or a canvas call the recorder does not know keeps its lines of text (`text`) too. The outline of a line drawn as fill and stroke is an `/Artifact`, so a screen reader no longer reads the line twice. `svgToScene` reports what each `<text>` says (`text`).
