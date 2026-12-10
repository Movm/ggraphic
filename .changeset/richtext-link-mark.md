---
'@ggraphic/schema': minor
---

Site rich text may carry links: `RICH_TEXT_MARK_TYPES` gains `link`, and a mark may carry `attrs`. A `link` mark is only valid with an `attrs.href` that `isSafeLinkHref` accepts: `http(s)://` with a host, `mailto:` or `tel:`, at most `RICH_TEXT_LINK_MAX_LENGTH` (2000) characters, no surrounding whitespace. `javascript:`, `data:` and relative targets are refused, so stored site content can never run code; renderers should check `isSafeLinkHref` again before writing `href`. Other attrs the editor adds (`target`, `rel`) pass through. `CanvasRichTextMark` leaves `link` out: canvas texts have nothing to click.
