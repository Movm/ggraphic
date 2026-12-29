// SPDX-License-Identifier: AGPL-3.0-only
/** The hero in its two variants. Runs in vite.config.ts only; the page gets finished HTML. */
export type HeroVariant = 'dark' | 'light';

const PHOTO = {
  // `sizes`: the photo keeps its ratio at the hero's height, so narrow screens crop a wide image.
  dark: { height: 1185, sizes: 'max(1414px, 100vw)' },
  light: { height: 972, sizes: 'max(941px, 100vw)' },
} as const;

const WIDTHS = [960, 1440, 1904];

const srcset = (variant: HeroVariant, ext: string) =>
  WIDTHS.map((w) => `/src/assets/photo/${variant}-${w}.${ext} ${w}w`).join(', ');

/** Photo and frame share one box of fixed ratio: the frame is placed in % and must stay on the person. */
const photoHtml = (variant: HeroVariant) => `
        <div class="photo">
          <picture>
            <source type="image/avif" srcset="${srcset(variant, 'avif')}" sizes="${PHOTO[variant].sizes}" />
            <img src="/src/assets/photo/${variant}-1904.jpg" srcset="${srcset(variant, 'jpg')}" sizes="${PHOTO[variant].sizes}" width="1904" height="${PHOTO[variant].height}" fetchpriority="high" alt="Demonstration in Köln: Ein junger Mann mit Maske reckt die Faust, links ein Schild mit der Aufschrift Power 2 the People" />
          </picture>
          <span class="frame" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
        </div>`;

const TOP = `
        <header class="top">
          <a class="wordmark" href="#start">ggraphic</a>
          <nav aria-label="Hauptmenü"><a href="https://github.com/Movm/ggraphic">GitHub</a></nav>
        </header>`;

const CLAIM = `
        <div class="claim">
          <h1 lang="en">Good graphics<br />for good people.</h1>
          <div class="intro">
            <p>Der offene Design&#8209;Editor für Vereine, Initiativen und Kampagnen. Wie Canva, nur auf deinem eigenen Server.</p>
            <a class="cta" href="#loslegen">Loslegen</a>
          </div>
        </div>`;

export function heroHtml(variant: HeroVariant, withPhoto: boolean): string {
  const photo = withPhoto ? photoHtml(variant) : '';
  if (variant === 'dark') {
    return `<section class="hero hero--dark">${photo}${TOP}${CLAIM}
      </section>`;
  }
  return `<section class="hero hero--light">
        <div class="text">${TOP}${CLAIM}
        </div>${photo ? `\n        <div class="stage">${photo}\n        </div>` : ''}
      </section>`;
}
