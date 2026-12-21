---
'@ggraphic/editor': patch
---

The thin hover outline no longer stays behind at a photo's uncropped size after a crop. While cropping, the full photo is an element of its own; ending the crop by keyboard (Done, Esc, Enter) sent no pointer event, so the outline drawn around it stayed next to the cropped selection. The outline is now checked again after every redraw: it goes when its element is selected, removed or no longer an element of its own, and follows the element when its size changes.
