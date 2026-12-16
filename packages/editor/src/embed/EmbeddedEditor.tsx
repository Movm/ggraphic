// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What `GgraphicEditor` renders in the browser: the editor's registers filled from the props,
 * a React Query client, the host services and the editor shell.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type CSSProperties, use, useMemo, useRef, useState } from 'react';

import { type CanvasEditorServices, CanvasEditorProvider } from '../CanvasEditorProvider.js';
import { CanvasEditorShell } from '../components/CanvasEditor/CanvasEditorShell.js';
import { DEFAULT_FORMAT_ID } from '../formats/index.js';
import { slotBudgetFor } from '../page/slotBudgets.js';

import { BLANK_PAGE_ID } from './blankPage.js';
import { syncRegisters } from './registers.js';
import { type GgraphicDocument, type GgraphicEditorProps } from './types.js';

export { BLANK_PAGE_ID };

const NOOP = () => {};

/** The editor fills the host's box (`--editor-height`), not the viewport. */
const FILL_HOST_BOX = { display: 'contents', '--editor-height': '100%' } as CSSProperties;

export default function EmbeddedEditor({
  brand,
  templates,
  document,
  onChange,
  services,
  locale = 'en',
  queryClient,
  title,
  exportApiRef,
}: GgraphicEditorProps) {
  // A pending pack suspends here, inside `GgraphicEditor`'s Suspense boundary.
  const pack = templates instanceof Promise ? use(templates) : templates;
  syncRegisters(brand, locale, pack);

  const [ownClient] = useState(() => new QueryClient());
  const client = queryClient ?? ownClient;

  const merged = useMemo<CanvasEditorServices>(
    () => ({
      slotBudgets: {
        budgetFor: (page, id) => slotBudgetFor(page, id, pack.templateOf),
      },
      ...services,
    }),
    [services, pack]
  );

  // The document is read once: the editor owns it from here, and reports it through `onChange`.
  const [opened] = useState<GgraphicDocument>(
    () =>
      document ?? {
        formatId: DEFAULT_FORMAT_ID,
        pages: [{ configId: pack.definitions[0]?.id ?? BLANK_PAGE_ID, state: {} }],
      }
  );
  // The host may pass a new `onChange` every render: the editor reads it at call time.
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const [report] = useState(
    () => (pages: GgraphicDocument['pages']) =>
      onChangeRef.current?.({ formatId: opened.formatId, pages })
  );

  return (
    <QueryClientProvider client={client}>
      <CanvasEditorProvider services={merged}>
        <div style={FILL_HOST_BOX}>
          <CanvasEditorShell
            initialConfigId={opened.pages[0]?.configId ?? BLANK_PAGE_ID}
            initialPages={opened.pages}
            initialProps={{}}
            formatId={opened.formatId}
            {...(title !== undefined && { documentTitle: title })}
            onExport={NOOP}
            onCancel={NOOP}
            galleryAutoSave={false}
            {...(exportApiRef !== undefined && { exportApiRef })}
            {...(onChange !== undefined && { onPagesChange: report })}
          />
        </div>
      </CanvasEditorProvider>
    </QueryClientProvider>
  );
}
