// SPDX-License-Identifier: AGPL-3.0-only
/** The embedding surface: one component, its props and the document it stores. */
export { BLANK_PAGE_ID } from './blankPage.js';
export { GgraphicEditor } from './GgraphicEditor.js';
export { GgraphicPreview } from './GgraphicPreview.js';
export { loadTemplatePack } from './loadTemplatePack.js';
export {
  type GgraphicDocument,
  type GgraphicEditorProps,
  type GgraphicPreviewPage,
  type GgraphicPreviewProps,
} from './types.js';
export { templatePackFromJson, type TemplatePack } from '../page/templatePack.js';
export { type CanvasEditorExportApi } from '../components/CanvasEditor/types.js';
