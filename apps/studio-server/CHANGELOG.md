# @ggraphic/studio-server

## 0.1.0-alpha.43

### Minor Changes

- 8f54aa9: `LOGIN_REQUIRED=false` runs Studio without an account for one person on their own computer; it then answers only on localhost. With a login, the first start prints a setup link instead of a bare token. Opening it leaves only email, name and password to fill in; the link or a token can still be pasted into the setup page.

### Patch Changes

- Updated dependencies [a53754b]
  - @ggraphic/ai@0.1.0-alpha.3
  - @ggraphic/core@0.1.0-alpha.11
  - @ggraphic/schema@0.1.0-alpha.9

## 0.1.0-alpha.42

### Minor Changes

- 6494b45: `ORG_STORAGE_MAX_BYTES` limits how much storage the uploads, logos and fonts of one organisation may take together. There is no limit unless you set it; Studio warns at start when registration is open without one.

### Patch Changes

- Updated dependencies [102c61c]
- Updated dependencies [d94f8ed]
  - @ggraphic/schema@0.1.0-alpha.8
  - @ggraphic/ai@0.1.0-alpha.2
  - @ggraphic/core@0.1.0-alpha.10

## 0.1.0-alpha.41

No changes in this release.

## 0.1.0-alpha.40

No changes in this release.

## 0.1.0-alpha.39

## 0.1.0-alpha.38

## 0.1.0-alpha.37

## 0.1.0-alpha.36

## 0.1.0-alpha.35

## 0.1.0-alpha.34

## 0.1.0-alpha.33

## 0.1.0-alpha.32

### Patch Changes

- Updated dependencies [3dfcbbe]
  - @ggraphic/core@0.1.0-alpha.9

## 0.1.0-alpha.31

## 0.1.0-alpha.30

## 0.1.0-alpha.29

## 0.1.0-alpha.28

### Patch Changes

- Updated dependencies [dcfa7da]
  - @ggraphic/core@0.1.0-alpha.8

## 0.1.0-alpha.27

## 0.1.0-alpha.26

## 0.1.0-alpha.25

## 0.1.0-alpha.24

## 0.1.0-alpha.23

## 0.1.0-alpha.22

## 0.1.0-alpha.21

## 0.1.0-alpha.20

## 0.1.0-alpha.19

### Patch Changes

- Updated dependencies [cb2479a]
- Updated dependencies [da074cb]
  - @ggraphic/schema@0.1.0-alpha.7

## 0.1.0-alpha.18

## 0.1.0-alpha.17

### Patch Changes

- Updated dependencies [68baa26]
  - @ggraphic/core@0.1.0-alpha.7
  - @ggraphic/schema@0.1.0-alpha.6

## 0.1.0-alpha.16

## 0.1.0-alpha.15

## 0.1.0-alpha.14

## 0.1.0-alpha.13

### Patch Changes

- Updated dependencies [234f4f9]
- Updated dependencies [49cfc0b]
  - @ggraphic/core@0.1.0-alpha.6
  - @ggraphic/schema@0.1.0-alpha.5

## 0.1.0-alpha.12

### Patch Changes

- Updated dependencies [671a0ba]
- Updated dependencies [b210a60]
- Updated dependencies [6c20561]
  - @ggraphic/core@0.1.0-alpha.5
  - @ggraphic/schema@0.1.0-alpha.4

## 0.1.0-alpha.11

### Patch Changes

- Updated dependencies [5d34304]
  - @ggraphic/core@0.1.0-alpha.4

## 0.1.0-alpha.10

### Patch Changes

- Updated dependencies [2297fbb]
  - @ggraphic/schema@0.1.0-alpha.3

## 0.1.0-alpha.9

## 0.1.0-alpha.8

## 0.1.0-alpha.7

## 0.1.0-alpha.6

### Patch Changes

- Updated dependencies [064350e]
- Updated dependencies [d570cbc]
  - @ggraphic/core@0.1.0-alpha.3

## 0.1.0-alpha.5

## 0.1.0-alpha.4

## 0.1.0-alpha.3

### Patch Changes

- Updated dependencies [cfeca71]
  - @ggraphic/ai@0.1.0-alpha.1
  - @ggraphic/core@0.1.0-alpha.2
  - @ggraphic/schema@0.1.0-alpha.2

## 0.1.0-alpha.2

### Patch Changes

- Updated dependencies [fe90a3b]
  - @ggraphic/schema@0.1.0-alpha.1

## 0.1.0-alpha.1

### Patch Changes

- Updated dependencies [0a2be62]
  - @ggraphic/core@0.1.0-alpha.1

## 0.1.0-alpha.0

### Minor Changes

- 3534ffa: Replace the bundled fonts PT Sans and Vollkorn with the open Instrument Sans and Fraunces. `brandDefault.fonts` now names Raleway, Instrument Sans and Fraunces. Saved designs and brand packs that still name "PT Sans" or "Vollkorn" keep rendering: the editor maps the old families to the new ones when loading, painting, measuring and exporting to PPTX (`FONT_FAMILY_ALIASES`); stored data is not rewritten.
- 86595b8: Studio is single-user for now: the organisation, member and invitation routes are gone (tables and `/api/orgs/:orgId/...` URLs stay), and every account gets a personal organisation. Deleted projects move to a 30-day trash (restore, delete now, a purge job; `TRASH_PURGE_ENABLED=false` switches it off). The brand `PUT` takes three colours and derives the other roles and the grounds.

### Patch Changes

- Updated dependencies [45adebc]
- Updated dependencies [f1886fc]
- Updated dependencies [abbea93]
- Updated dependencies [74008f0]
- Updated dependencies [6c342cb]
- Updated dependencies [7c31154]
- Updated dependencies [d9847b8]
- Updated dependencies [591386d]
- Updated dependencies [811b5f5]
- Updated dependencies [cd4897e]
- Updated dependencies [b9037ee]
- Updated dependencies [c7e390f]
- Updated dependencies [d44dc48]
- Updated dependencies [f371673]
- Updated dependencies [cc5ee96]
- Updated dependencies [2761974]
- Updated dependencies [11295d8]
- Updated dependencies [5807f36]
- Updated dependencies [3534ffa]
- Updated dependencies [45d469b]
- Updated dependencies [2956336]
- Updated dependencies [10cce2c]
- Updated dependencies [3711f1b]
  - @ggraphic/ai@0.1.0-alpha.0
  - @ggraphic/core@0.1.0-alpha.0
  - @ggraphic/schema@0.1.0-alpha.0
