// SPDX-License-Identifier: AGPL-3.0-only
/** The two controls of the section with the five lines: the switch between Studio and app, and the copy button. */
const root = document.querySelector<HTMLElement>('section.start')!;
const picks = [...root.querySelectorAll<HTMLButtonElement>('[data-pick]')];
const copy = root.querySelector<HTMLButtonElement>('.copy')!;
const label = copy.querySelector('span')!;
const COPY = label.textContent;
const [COPIED, SELECT] =
  document.documentElement.lang === 'de'
    ? ['Kopiert', 'Bitte markieren']
    : ['Copied', 'Please select'];
let mode = 'studio';
let timer: number | undefined;

function show(next: string) {
  mode = next;
  for (const pick of picks)
    pick.setAttribute('aria-pressed', String(pick.dataset['pick'] === mode));
  for (const el of root.querySelectorAll<HTMLElement>('[data-for]')) {
    el.hidden = el.dataset['for'] !== mode;
  }
  label.textContent = COPY;
}

for (const pick of picks) pick.addEventListener('click', () => show(pick.dataset['pick']!));

copy.addEventListener('click', async () => {
  const lines = [...root.querySelectorAll(`.code[data-for="${mode}"] code`)];
  try {
    await navigator.clipboard.writeText(lines.map((line) => line.textContent).join('\n'));
    label.textContent = COPIED;
  } catch {
    label.textContent = SELECT;
  }
  window.clearTimeout(timer);
  timer = window.setTimeout(() => (label.textContent = COPY), 2000);
});
