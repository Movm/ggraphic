# @ggraphic/studio

## 0.1.0-alpha.43

### Minor Changes

- 8f54aa9: `LOGIN_REQUIRED=false` runs Studio without an account for one person on their own computer; it then answers only on localhost. With a login, the first start prints a setup link instead of a bare token. Opening it leaves only email, name and password to fill in; the link or a token can still be pasted into the setup page.

### Patch Changes

- Updated dependencies [a53754b]
- Updated dependencies [7ebdb73]
  - @ggraphic/core@0.1.0-alpha.11
  - @ggraphic/editor@0.1.0-alpha.43
  - @ggraphic/schema@0.1.0-alpha.9
  - @ggraphic/templates-open@0.1.0-alpha.3
  - @ggraphic/ui@0.1.0-alpha.4

## 0.1.0-alpha.42

### Minor Changes

- 6494b45: `ORG_STORAGE_MAX_BYTES` limits how much storage the uploads, logos and fonts of one organisation may take together. There is no limit unless you set it; Studio warns at start when registration is open without one.

### Patch Changes

- Updated dependencies [7d77796]
- Updated dependencies [102c61c]
- Updated dependencies [d94f8ed]
  - @ggraphic/editor@0.1.0-alpha.42
  - @ggraphic/schema@0.1.0-alpha.8
  - @ggraphic/core@0.1.0-alpha.10
  - @ggraphic/templates-open@0.1.0-alpha.2
  - @ggraphic/ui@0.1.0-alpha.3

## 0.1.0-alpha.41

### Patch Changes

- Updated dependencies [2ffd9ad]
  - @ggraphic/editor@0.1.0-alpha.41
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.40

### Patch Changes

- Updated dependencies [a247b6e]
- Updated dependencies [753fdb2]
  - @ggraphic/editor@0.1.0-alpha.40
  - @ggraphic/ui@0.1.0-alpha.2
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.39

### Patch Changes

- Updated dependencies [78449da]
  - @ggraphic/editor@0.1.0-alpha.39
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.38

### Patch Changes

- Updated dependencies [4e122cd]
  - @ggraphic/editor@0.1.0-alpha.38
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.37

### Patch Changes

- 0608e11: `GgraphicPreview` in `@ggraphic/editor/embed` draws a template of a pack (`templateId`) or a stored page (`page`) as an image, without mounting an editor: `<GgraphicPreview brand templates templateId />`. It takes the same `brand`, `templates` and `locale` as `GgraphicEditor` and fills the same registers, now in one shared function. Pages are drawn through the editor's own canvas, one at a time offscreen, and cached per template, format, scheme, size and brand. `schemeId` picks a colour scheme of the template.

  The queue that renders previews moved from the Studio into the package and is exported from `@ggraphic/editor/shell` (`requestPreview`, `PreviewHost`, `cachedPreview`, `resetPreviews`, `PreviewJob`); the Studio's template gallery uses it.

- Updated dependencies [0608e11]
- Updated dependencies [b1ce2ef]
- Updated dependencies [6a18662]
- Updated dependencies [03ecff8]
  - @ggraphic/editor@0.1.0-alpha.37
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.36

### Patch Changes

- Updated dependencies [615b870]
  - @ggraphic/editor@0.1.0-alpha.36
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.35

### Patch Changes

- Updated dependencies [4c8a848]
  - @ggraphic/editor@0.1.0-alpha.35
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.34

### Patch Changes

- Updated dependencies [34fa740]
- Updated dependencies [9e72307]
- Updated dependencies [814ffa9]
  - @ggraphic/editor@0.1.0-alpha.34
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.33

### Patch Changes

- Updated dependencies [8de52cc]
  - @ggraphic/editor@0.1.0-alpha.33
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.32

### Patch Changes

- Updated dependencies [3dfcbbe]
  - @ggraphic/editor@0.1.0-alpha.32
  - @ggraphic/core@0.1.0-alpha.9
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.31

### Patch Changes

- Updated dependencies [431f926]
- Updated dependencies [5e52d94]
- Updated dependencies [f395857]
- Updated dependencies [ff5f6db]
- Updated dependencies [c74cef4]
  - @ggraphic/editor@0.1.0-alpha.31
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.30

### Patch Changes

- Updated dependencies [7471b9f]
- Updated dependencies [255f97a]
- Updated dependencies [559d70d]
  - @ggraphic/editor@0.1.0-alpha.30
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.29

### Patch Changes

- Updated dependencies [f26a77b]
- Updated dependencies [a196b68]
- Updated dependencies [2f76011]
  - @ggraphic/editor@0.1.0-alpha.29
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.28

### Patch Changes

- Updated dependencies [dcfa7da]
  - @ggraphic/core@0.1.0-alpha.8
  - @ggraphic/editor@0.1.0-alpha.28
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.27

### Patch Changes

- Updated dependencies [b6f4082]
  - @ggraphic/editor@0.1.0-alpha.27
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.26

### Patch Changes

- Updated dependencies [7221b8b]
  - @ggraphic/editor@0.1.0-alpha.26
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.25

### Patch Changes

- Updated dependencies [8aba8a4]
  - @ggraphic/editor@0.1.0-alpha.25
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.24

### Patch Changes

- Updated dependencies [88e1253]
  - @ggraphic/editor@0.1.0-alpha.24
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.23

### Patch Changes

- Updated dependencies [3987775]
  - @ggraphic/editor@0.1.0-alpha.23
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.22

### Patch Changes

- Updated dependencies [8ea015a]
  - @ggraphic/editor@0.1.0-alpha.22
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.21

### Patch Changes

- Updated dependencies [11552c1]
  - @ggraphic/editor@0.1.0-alpha.21
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.20

### Patch Changes

- Updated dependencies [676178b]
- Updated dependencies [6f882cf]
- Updated dependencies [42cc465]
- Updated dependencies [49faad0]
- Updated dependencies [519b618]
- Updated dependencies [3c815f4]
- Updated dependencies [fb21291]
- Updated dependencies [b14e7bc]
- Updated dependencies [1268fe7]
- Updated dependencies [6835ff5]
  - @ggraphic/editor@0.1.0-alpha.20
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.19

### Patch Changes

- Updated dependencies [e4fe77b]
- Updated dependencies [cb2479a]
- Updated dependencies [da074cb]
  - @ggraphic/editor@0.1.0-alpha.19
  - @ggraphic/schema@0.1.0-alpha.7
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.18

### Patch Changes

- Updated dependencies [6247faa]
  - @ggraphic/editor@0.1.0-alpha.18
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.17

### Patch Changes

- Updated dependencies [68baa26]
  - @ggraphic/core@0.1.0-alpha.7
  - @ggraphic/schema@0.1.0-alpha.6
  - @ggraphic/editor@0.1.0-alpha.17
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.16

### Patch Changes

- Updated dependencies [cad2851]
  - @ggraphic/editor@0.1.0-alpha.16
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.15

### Patch Changes

- Updated dependencies [7e0ec79]
  - @ggraphic/editor@0.1.0-alpha.15
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.14

### Patch Changes

- Updated dependencies [0960e2e]
  - @ggraphic/editor@0.1.0-alpha.14
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.13

### Patch Changes

- Updated dependencies [234f4f9]
- Updated dependencies [49cfc0b]
  - @ggraphic/core@0.1.0-alpha.6
  - @ggraphic/editor@0.1.0-alpha.13
  - @ggraphic/schema@0.1.0-alpha.5
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.12

### Patch Changes

- Updated dependencies [671a0ba]
- Updated dependencies [b210a60]
- Updated dependencies [6c20561]
  - @ggraphic/core@0.1.0-alpha.5
  - @ggraphic/schema@0.1.0-alpha.4
  - @ggraphic/editor@0.1.0-alpha.12
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.11

### Patch Changes

- Updated dependencies [5d34304]
- Updated dependencies [6fc2f59]
- Updated dependencies [56e9208]
  - @ggraphic/core@0.1.0-alpha.4
  - @ggraphic/editor@0.1.0-alpha.11
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.10

### Patch Changes

- Updated dependencies [2297fbb]
  - @ggraphic/editor@0.1.0-alpha.10
  - @ggraphic/schema@0.1.0-alpha.3
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.9

### Patch Changes

- Updated dependencies [b2d1dd1]
- Updated dependencies [ab6dea2]
  - @ggraphic/editor@0.1.0-alpha.9
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.8

### Patch Changes

- Updated dependencies [f585f15]
  - @ggraphic/editor@0.1.0-alpha.8
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.7

### Patch Changes

- Updated dependencies [e3124dd]
- Updated dependencies [95288f2]
- Updated dependencies
  - @ggraphic/editor@0.1.0-alpha.7
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.6

### Patch Changes

- Updated dependencies [e7a5637]
- Updated dependencies [064350e]
- Updated dependencies [d570cbc]
- Updated dependencies [3d987af]
- Updated dependencies [5c0f142]
  - @ggraphic/editor@0.1.0-alpha.6
  - @ggraphic/core@0.1.0-alpha.3
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.5

### Patch Changes

- Updated dependencies [a9a467c]
  - @ggraphic/editor@0.1.0-alpha.5
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.4

### Patch Changes

- Updated dependencies [0ed7bdb]
  - @ggraphic/editor@0.1.0-alpha.4
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.3

### Patch Changes

- Updated dependencies [532ecff]
- Updated dependencies [49f3140]
- Updated dependencies [74f0c84]
- Updated dependencies [5be7dcc]
- Updated dependencies [24a0d79]
- Updated dependencies [34c88be]
- Updated dependencies [6fad500]
- Updated dependencies [8b286ef]
- Updated dependencies [cfeca71]
- Updated dependencies [137096d]
- Updated dependencies [73f7316]
  - @ggraphic/editor@0.1.0-alpha.3
  - @ggraphic/core@0.1.0-alpha.2
  - @ggraphic/schema@0.1.0-alpha.2
  - @ggraphic/ui@0.1.0-alpha.1
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.2

### Patch Changes

- Updated dependencies [bdd1320]
- Updated dependencies [01c1fab]
- Updated dependencies [0b8da42]
- Updated dependencies [3211079]
- Updated dependencies [d101d84]
- Updated dependencies [6676a77]
- Updated dependencies [ef97b05]
- Updated dependencies [a95f304]
- Updated dependencies [e9a3d1a]
- Updated dependencies [0a75b5c]
- Updated dependencies [89a7b84]
- Updated dependencies [bd40ea0]
- Updated dependencies [feb274d]
- Updated dependencies [fe90a3b]
- Updated dependencies [6dd815a]
- Updated dependencies [6c4abd9]
- Updated dependencies [c8b3945]
- Updated dependencies [facbe6b]
- Updated dependencies [45b8f3a]
- Updated dependencies [ba99f4f]
- Updated dependencies [bbede91]
- Updated dependencies [7a3bf1b]
- Updated dependencies [88aa4d8]
- Updated dependencies [555a2e6]
- Updated dependencies [89a7b84]
  - @ggraphic/editor@0.1.0-alpha.2
  - @ggraphic/schema@0.1.0-alpha.1
  - @ggraphic/templates-open@0.1.0-alpha.1

## 0.1.0-alpha.1

### Patch Changes

- Updated dependencies [0a2be62]
- Updated dependencies [ee8b50f]
- Updated dependencies [37bceca]
- Updated dependencies [d17ef7d]
- Updated dependencies [d74febd]
- Updated dependencies [e092ec1]
  - @ggraphic/core@0.1.0-alpha.1
  - @ggraphic/editor@0.1.0-alpha.1
  - @ggraphic/templates-open@0.1.0-alpha.0

## 0.1.0-alpha.0

### Minor Changes

- 3534ffa: Replace the bundled fonts PT Sans and Vollkorn with the open Instrument Sans and Fraunces. `brandDefault.fonts` now names Raleway, Instrument Sans and Fraunces. Saved designs and brand packs that still name "PT Sans" or "Vollkorn" keep rendering: the editor maps the old families to the new ones when loading, painting, measuring and exporting to PPTX (`FONT_FAMILY_ALIASES`); stored data is not rewritten.
- b647e71: Add `PromptComposer`, `ChipGroup`, `PromptHero`, `Tile`/`TileList` and `Avatar` to `@ggraphic/ui`, and rebuild the Studio start page with them: dark prompt band, format chips inside the prompt card, recent projects in a scrolling row and a "Start from a template" gallery.

### Patch Changes

- Updated dependencies [9f91a24]
- Updated dependencies [f1886fc]
- Updated dependencies [abbea93]
- Updated dependencies [74008f0]
- Updated dependencies [6c342cb]
- Updated dependencies [7c31154]
- Updated dependencies [082e890]
- Updated dependencies [d9847b8]
- Updated dependencies [591386d]
- Updated dependencies [811b5f5]
- Updated dependencies [07d120c]
- Updated dependencies [cd4897e]
- Updated dependencies [b9037ee]
- Updated dependencies [c7e390f]
- Updated dependencies [2c6031f]
- Updated dependencies [51310c0]
- Updated dependencies [d44dc48]
- Updated dependencies [f4876b4]
- Updated dependencies [f371673]
- Updated dependencies [cc5ee96]
- Updated dependencies [2761974]
- Updated dependencies [11295d8]
- Updated dependencies [f89e220]
- Updated dependencies [5807f36]
- Updated dependencies [e79e3e3]
- Updated dependencies [bd901ad]
- Updated dependencies [6e580f2]
- Updated dependencies [e2e72c3]
- Updated dependencies [3534ffa]
- Updated dependencies [92df26a]
- Updated dependencies [34d01bb]
- Updated dependencies [45d469b]
- Updated dependencies [b647e71]
- Updated dependencies [2956336]
- Updated dependencies [10cce2c]
- Updated dependencies [2d94890]
- Updated dependencies [3711f1b]
- Updated dependencies [ddc790b]
- Updated dependencies [42124f6]
  - @ggraphic/editor@0.1.0-alpha.0
  - @ggraphic/core@0.1.0-alpha.0
  - @ggraphic/schema@0.1.0-alpha.0
  - @ggraphic/ui@0.1.0-alpha.0
  - @ggraphic/templates-open@0.1.0-alpha.0
