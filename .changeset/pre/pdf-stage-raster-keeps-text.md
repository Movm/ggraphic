---
'@ggraphic/editor': patch
---

Vector PDF: an element drawn from the stage as one picture, because an image of it could not be read, keeps its words. Its raster op carries the element's lines of text (`text`), and the PDF writes the picture as a `/P` with that text as `/ActualText`, as for text no font can draw. Before, the picture was an `/Artifact`, so a screen reader and text extraction found none of the element's text while the file still claimed PDF/UA-1. A picture without text stays an artifact, or a `/Figure` with its alt text.
