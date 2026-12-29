// SPDX-License-Identifier: AGPL-3.0-only
/** The start page in both languages. Runs in vite.config.ts only; the page gets finished HTML. */
import { PATHS, START_ANCHOR, STUDIO_DEMO, type Locale } from './locale.ts';

const TEXT = {
  en: {
    pointsLabel: 'What ggraphic can do',
    templates: 'templates',
    templatesText:
      'From a post to a presentation. All in the public domain, so you may change them freely.',
    brand: 'Your brand',
    brandText: 'Set your colours, fonts and logo once. Every template takes them on.',
    ai: 'AI, if you want it',
    export: 'Your export',
    exportText: 'Ready as PNG, PDF or PowerPoint.',
    where: 'Where should ggraphic run?',
    asStudio: 'As a Studio',
    inApp: 'In your app',
    copy: 'Copy code',
    yourApp: 'Your app',
    shotAlt: 'The ggraphic editor with a poster: This Saturday we plant',
    aiText:
      'You name the topic, it picks a template and writes the text. With Mistral, Ollama or another model.',
    title:
      'Five lines to your own editor.<br /><span>As a Studio for your team or inside your app.</span>',
    studioNote:
      'Needs Docker and about 1 GB of RAM. Then open <code>localhost:8080</code> and create your account. <code>docker compose logs studio</code> shows the code for it. <a href="https://github.com/Movm/ggraphic/blob/main/docs/self-hosting.md">Full guide</a>',
    appNote:
      'First run <code>npm i @ggraphic/editor@alpha @ggraphic/brand-default@alpha @ggraphic/templates-open@alpha konva react-konva</code> once. Then put <code>{editor}</code> where people should design in your React app. You connect saving and AI yourself.',
    alpha: 'ggraphic is an alpha. Do not use it yet for anything you cannot afford to lose.',
    appNav: '<span>Events</span><span>Contacts</span><span class="on">Design</span>',
    caption: `The real editor, with its own colours and font. <a href="${PATHS.demo.en}">Edit the poster in the demo</a> or <a href="${STUDIO_DEMO}">try the whole Studio</a>. <span data-for="app" hidden>Licence AGPL-3.0: whoever builds it into an app and offers that app to others must publish its source code too.</span>`,
  },
  de: {
    pointsLabel: 'Was ggraphic kann',
    templates: 'Vorlagen',
    templatesText: 'Vom Beitrag bis zur Präsentation. Alle gemeinfrei, du darfst sie frei umbauen.',
    brand: 'Deine Marke',
    brandText: 'Farben, Schriften und Logo legst du einmal fest. Jede Vorlage übernimmt sie.',
    ai: 'KI, wenn du willst',
    export: 'Dein Export',
    exportText: 'Fertig als PNG, PDF oder PowerPoint.',
    where: 'Wo soll ggraphic laufen?',
    asStudio: 'Als Studio',
    inApp: 'In deiner App',
    copy: 'Code kopieren',
    yourApp: 'Deine App',
    shotAlt: 'Der ggraphic-Editor mit einem Plakat: Samstag wird gepflanzt',
    aiText:
      'Du gibst das Thema vor, sie wählt eine Vorlage und schreibt den Text. Mit Mistral, Ollama oder einem anderen Modell.',
    title:
      'Fünf Zeilen bis zum eigenen Editor.<br /><span>Als Studio für dein Team oder in deiner App.</span>',
    studioNote:
      'Braucht Docker und rund 1 GB RAM. Danach öffnest du <code>localhost:8080</code> und legst dein Konto an. Den Code dafür zeigt <code>docker compose logs studio</code>. <a href="https://github.com/Movm/ggraphic/blob/main/docs/self-hosting.md">Ganze Anleitung</a>',
    appNote:
      'Vorher einmal <code>npm i @ggraphic/editor@alpha @ggraphic/brand-default@alpha @ggraphic/templates-open@alpha konva react-konva</code>. Danach setzt du <code>{editor}</code> in deiner React-App an die Stelle, an der gestaltet werden soll. Speichern und KI schließt du selbst an.',
    alpha: 'ggraphic ist eine Alpha. Nutze es noch nicht für Dinge, die du nicht verlieren darfst.',
    appNav: '<span>Termine</span><span>Kontakte</span><span class="on">Gestalten</span>',
    caption: `Der echte Editor, mit eigenen Farben und eigener Schrift. <a href="${PATHS.demo.de}">Bearbeite das Plakat in der Demo</a> oder <a href="${STUDIO_DEMO}" hreflang="en">probier das ganze Studio aus</a> (auf Englisch). <span data-for="app" hidden>Lizenz AGPL-3.0: Wer ihn einbaut und die App anderen anbietet, muss auch deren Quellcode offenlegen.</span>`,
  },
};

export function startHtml(locale: Locale, hero: string, templates: number): string {
  const t = TEXT[locale];
  return `<main id="start">
      ${hero}

      <div class="wrap">
        <section class="points" aria-label="${t.pointsLabel}">
          <div>
            <h2>
              ${templates}
              ${t.templates}
            </h2>
            <p>${t.templatesText}</p>
          </div>
          <div>
            <h2>${t.brand}</h2>
            <p>${t.brandText}</p>
          </div>
          <div>
            <h2>${t.ai}</h2>
            <p>${t.aiText}</p>
          </div>
          <div>
            <h2>${t.export}</h2>
            <p>${t.exportText}</p>
          </div>
        </section>

        <section class="start" id="${START_ANCHOR[locale]}">
          <h2>${t.title}</h2>

          <div class="panel">
            <div class="switch" role="group" aria-label="${t.where}">
              <button type="button" data-pick="studio" aria-pressed="true">${t.asStudio}</button>
              <button type="button" data-pick="app" aria-pressed="false">${t.inApp}</button>
            </div>
            <!-- Copied as shown: a line break inside a <code> would break the command. -->
            <!-- prettier-ignore -->
            <ol class="code" data-for="studio">
              <li><code>mkdir ggraphic-studio &amp;&amp; cd ggraphic-studio</code></li>
              <li><code>curl -fsSLO https://raw.githubusercontent.com/Movm/ggraphic/main/docker-compose.yml</code></li>
              <li><code>curl -fsSL https://raw.githubusercontent.com/Movm/ggraphic/main/.env.example -o .env</code></li>
              <li><code>sed -i.bak "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=$(openssl rand -hex 24)/" .env &amp;&amp; rm .env.bak</code></li>
              <li><code>docker compose up -d</code></li>
            </ol>
            <!-- prettier-ignore -->
            <ol class="code" data-for="app" hidden>
              <li><code>import '@ggraphic/editor/styles/compiled.css';</code></li>
              <li><code>import { defaultBrand } from '@ggraphic/brand-default';</code></li>
              <li><code>import { GgraphicEditor, loadTemplatePack } from '@ggraphic/editor/embed';</code></li>
              <li><code>import { OPEN_TEMPLATES } from '@ggraphic/templates-open';</code></li>
              <li><code>export const editor = &lt;GgraphicEditor locale="${locale}" brand={defaultBrand} templates={loadTemplatePack(OPEN_TEMPLATES)} /&gt;;</code></li>
            </ol>
            <div class="note">
              <div>
                <p data-for="studio">${t.studioNote}</p>
                <p data-for="app" hidden>${t.appNote}</p>
                <p class="alpha">${t.alpha}</p>
              </div>
              <button type="button" class="cta copy">
                <span aria-live="polite">${t.copy}</span>
              </button>
            </div>
          </div>

          <figure class="shot">
            <div class="window">
              <div class="appbar" data-for="app" hidden aria-hidden="true">
                <span>${t.yourApp}</span>
                <div>${t.appNav}</div>
              </div>
              <picture>
                <source
                  type="image/avif"
                  srcset="
                    /src/assets/editor-${locale}-800.avif   800w,
                    /src/assets/editor-${locale}-1600.avif 1600w,
                    /src/assets/editor-${locale}-2400.avif 2400w
                  "
                  sizes="max(660px, 94vw)"
                />
                <img
                  src="/src/assets/editor-${locale}-1600.jpg"
                  srcset="
                    /src/assets/editor-${locale}-800.jpg   800w,
                    /src/assets/editor-${locale}-1600.jpg 1600w,
                    /src/assets/editor-${locale}-2400.jpg 2400w
                  "
                  sizes="max(660px, 94vw)"
                  width="2400"
                  height="1600"
                  loading="lazy"
                  alt="${t.shotAlt}"
                />
              </picture>
            </div>
            <figcaption>${t.caption}
            </figcaption>
          </figure>
        </section>
      </div>
    </main>`;
}
