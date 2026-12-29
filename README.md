# ggraphic

[![CI](https://github.com/Movm/ggraphic/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Movm/ggraphic/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@ggraphic/editor/alpha?label=%40ggraphic%2Feditor)](https://www.npmjs.com/package/@ggraphic/editor)
[![Licence: AGPL-3.0-only](https://img.shields.io/badge/licence-AGPL--3.0--only-blue)](./LICENSE)

**An open-source design editor you can put into your own React app.** Think of a Canva-like editor that takes your brand, your templates and your storage as props, and gives you a typed document back.

[Website](https://ggraphic.de) · [Embedding guide](./packages/editor/skills/ggraphic-embed/SKILL.md) · [Examples](#examples) · [Self-hosting](#run-ggraphic-studio) · [Contributing](./CONTRIBUTING.md)

![The ggraphic editor in a React app: a sidebar with text, elements, uploads and tools, and on the canvas a poster with a photo of seedlings and the headline “Saturday we plant.”](./docs/assets/editor.jpg)

> [!WARNING]
> **ggraphic is alpha.** APIs, the document format and database migrations can change between versions, so pin exact ones. There has been no security review. Do not rely on it for anything you cannot afford to lose.

## Quick start

```bash
npm install --save-exact @ggraphic/editor@alpha @ggraphic/brand-default@alpha @ggraphic/templates-open@alpha
npm install react react-dom konva react-konva
```

Keep the `@alpha` tag: npm's `latest` can lag behind. You need React 19.3 or later and a bundler that handles ESM and CSS imports, such as Vite or Next.js.

```tsx
import { defaultBrand } from '@ggraphic/brand-default';
import '@ggraphic/brand-default/fonts';
import '@ggraphic/editor/styles/compiled.css';
import { GgraphicEditor, loadTemplatePack } from '@ggraphic/editor/embed';
import { OPEN_TEMPLATES } from '@ggraphic/templates-open';

const templates = loadTemplatePack(OPEN_TEMPLATES); // once, at module level

export function DesignEditor() {
  return (
    <div style={{ height: '100dvh' }}>
      <GgraphicEditor
        brand={defaultBrand}
        templates={templates}
        onChange={(doc) => localStorage.setItem('design', JSON.stringify(doc))}
      />
    </div>
  );
}
```

The editor fills the box you render it in, so that box needs a height. To open a stored design, pass it as `document`.

Next steps, all in the [embedding guide](./packages/editor/skills/ggraphic-embed/SKILL.md): your own brand with `defineBrand`, your own templates, uploads and AI through `services`, and export from your own buttons. The guide ships inside `@ggraphic/editor` as an agent skill, so coding agents find it in `node_modules` too.

## What you get

- **Brands as data.** Colours, fonts and a logo go in; the remaining colour roles are derived with contrast checks.
- **Templates as data.** Templates are JSON files in a versioned format. The open pack has 79 of them, in the public domain (CC0).
- **Export.** PNG, SVG, PDF with selectable text, and editable PowerPoint files.
- **Real-time collaboration.** Built on Yjs and Hocuspocus, through the [low-level setup](./packages/editor/skills/ggraphic-embed/SKILL.md#advanced-low-level-setup).
- **Whiteboard.** An unbounded [board surface](./packages/editor/skills/ggraphic-embed/SKILL.md#board-surface) with sticky notes, pen and connectors.
- **AI, if you want it.** Helpers that let a model pick a template and fill its text. You bring the model; without one, nothing is sent anywhere.
- **Server rendering.** The embed entry can be imported on the server, no `ssr: false` needed.
- **English and German** user interface.

## Examples

| Example                                | Shows                                                      |
| -------------------------------------- | ---------------------------------------------------------- |
| [Vite + React](./examples/vite-react/) | The smallest complete host, saving to `localStorage`       |
| [Next.js](./examples/next/)            | App Router, a server-rendered start page, a client editor  |
| [Expo](./examples/expo/)               | The editor in a React Native app, as an Expo DOM component |

The example code is MIT-licensed. The libraries it uses are not, see [Licence](#licence).

## Run ggraphic Studio

ggraphic Studio is the complete, self-hosted app built on these packages: projects, a brand, uploads and optional AI text drafts. You need Docker with the Compose plugin, not a clone of this repository:

```bash
mkdir ggraphic-studio && cd ggraphic-studio
curl -fsSLO https://raw.githubusercontent.com/Movm/ggraphic/main/docker-compose.yml
curl -fsSL https://raw.githubusercontent.com/Movm/ggraphic/main/.env.example -o .env
sed -i.bak "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$(openssl rand -hex 24)/" .env && rm .env.bak
docker compose up -d
docker compose logs studio   # the one-time setup token for the admin account
```

Then open <http://localhost:8080>. Configuration, backups and upgrades are in [docs/self-hosting.md](./docs/self-hosting.md).

## Packages

| Package                                                 | What it is                                                 |
| ------------------------------------------------------- | ---------------------------------------------------------- |
| [`@ggraphic/editor`](./packages/editor)                 | The editor UI. Start here                                  |
| [`@ggraphic/brand-default`](./packages/brand-default)   | A neutral brand with open-licensed fonts                   |
| [`@ggraphic/templates-open`](./packages/templates-open) | The open template pack (CC0-1.0)                           |
| [`@ggraphic/core`](./packages/core)                     | Brand packs, element model and the Yjs document codec      |
| [`@ggraphic/schema`](./packages/schema)                 | The document and template format                           |
| [`@ggraphic/collab`](./packages/collab)                 | The real-time collaboration session                        |
| [`@ggraphic/ai`](./packages/ai)                         | AI helpers without a network client of their own           |
| [`@ggraphic/editor-chrome`](./packages/editor-chrome)   | The sidebar shell on its own, without the canvas           |
| [`@ggraphic/ui`](./packages/ui)                         | Design tokens and React components used by Studio          |
| [`@ggraphic/react-native`](./packages/react-native)     | Bridge for React Native and Expo, not published to npm yet |

Studio lives in [`apps/studio`](./apps/studio) and [`apps/studio-server`](./apps/studio-server). More documentation is listed in [docs](./docs/README.md).

## Licence

The packages and Studio are [AGPL-3.0-only](./LICENSE). If you embed the packages in an application that you distribute or offer over a network, that application's source must be available under AGPL-compatible terms. There is no commercial licence for now.

Two parts are more permissive: the template pack is [CC0-1.0](./LICENSES/CC0-1.0.txt), and the code in `examples/` is [MIT](./LICENSES/MIT.txt). Package versions published under MPL-2.0 before the change to AGPL stay available under [MPL-2.0](./LICENSES/MPL-2.0.txt).

## Contributing

Bug reports, ideas and pull requests are welcome. [CONTRIBUTING.md](./CONTRIBUTING.md) covers setup, checks and changesets; [SUPPORT.md](./SUPPORT.md) says where to ask questions. Please report vulnerabilities privately, as described in [SECURITY.md](./SECURITY.md).

ggraphic was originally developed as part of the [Grünerator](https://github.com/netzbegruenung/Gruenerator) and relicensed by the copyright holder.
