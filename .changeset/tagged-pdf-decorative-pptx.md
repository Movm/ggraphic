---
'@ggraphic/editor': patch
---

Tagged PDF export and decorative marking in PPTX. The vector PDF now carries a structure tree (`/MarkInfo`, `/StructTreeRoot` with a parent tree, one `/Document` with a `/Sect` per page and a `/P` per text element in draw order); text is marked content, everything else (paths, pictures, shadows, crop marks) is an `/Artifact`; pages get `/StructParents` and `/Tabs /S`. New optional `WritePdfOptions.lang` (and `PdfExportOptions.lang`/`title` for `exportPagesPdf`) becomes the catalog `/Lang` (not written when absent); a title also sets `/ViewerPreferences /DisplayDocTitle`. In PPTX, shapes, pictures and shape-like raster stand-ins are declared decorative (Office `adec:decorative`), and the file name pptxgenjs wrote as the description of every picture is gone.
