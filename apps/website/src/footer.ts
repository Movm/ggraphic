// SPDX-License-Identifier: AGPL-3.0-only
/** The footer of both pages. Runs in vite.config.ts only, like the hero. */
export function footerHtml(page: 'start' | 'datenschutz'): string {
  const current = page === 'datenschutz' ? ' aria-current="page"' : '';
  // Only the start page shows the photo.
  const credit =
    page === 'start'
      ? `
          <p>Foto: <a href="https://unsplash.com/photos/mytR3RPU9OI">Daimian Lewis, Unsplash</a></p>`
      : '';
  return `<footer class="foot">
        <div class="foot-links">
          <nav aria-label="ggraphic">
            <a href="/#loslegen">Loslegen</a>
            <a href="/demo/">Demo</a>
            <a href="https://github.com/Movm/ggraphic/blob/main/docs/self-hosting.md">Anleitung</a>
            <a href="https://github.com/Movm/ggraphic">GitHub</a>
          </nav>
          <nav aria-label="Rechtliches">
            <a href="https://moritz-waechter.de/impressum">Impressum</a>
            <a href="/datenschutz/"${current}>Datenschutz</a>
          </nav>
        </div>
        <div class="foot-mark" aria-hidden="true">
          <p><span>g<span class="frame"><i></i><i></i><i></i><i></i></span></span>graphic</p>
        </div>
        <div class="foot-note">
          <p>Open Source, AGPL-3.0</p>${credit}
        </div>
      </footer>`;
}
