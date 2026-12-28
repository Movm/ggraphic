// SPDX-License-Identifier: AGPL-3.0-only
/** The editor shell: `CanvasEditorShell`, its provider, the shell extension points, layout, skeleton, page preview and announcements. */
export { ResizePopover, type ResizePopoverProps } from '../components/TopBar/ResizePopover.js';
export { type ShareAction, type ShareNav } from '../components/TopBar/ShareDropdown.js';
export { CanvasEditorShell } from '../components/CanvasEditor/CanvasEditorShell.js';
export {
  type CanvasEditorExportApi,
  type CanvasEditorHostChrome,
  type CanvasEditorProps,
  type PageWrapperProps,
} from '../components/CanvasEditor/types.js';
export {
  type CanvasAiEditBridge,
  CanvasEditorProvider,
  type CanvasSpecEditBridge,
  type ChatSectionContentProps,
  useCanvasEditorServices,
} from '../CanvasEditorProvider.js';
export {
  type EditorPagePickerProps,
  type EditorShellProviderProps,
  type EditorTabSectionProps,
  registerEditorShell,
  type EditorPagePicker,
  type EditorTabDefinition,
  type EditorAddPage,
  type EditorShellExtensions,
  type EditorTabDropHandle,
} from '../components/CanvasEditor/editorShell.js';
export { type PageOverlayApi, type PageOverlayElement } from '../components/PageOverlay.js';
export { type PageInheritance } from '../configs/pageInheritance.js';
export {
  type BlockInsertApi,
  BlockInsertContext,
  type BlockTarget,
  useBlockInsert,
} from '../components/CanvasEditor/blockInsertContext.js';
export { EDITOR_KEY_SHIELD_ATTRIBUTE } from '../components/CanvasEditor/hooks/usePageUndoRedoShortcuts.js';
export { CanvasEditorSkeleton } from '../components/CanvasEditorSkeleton.js';
export { PagePreview, type PagePreviewProps } from '../components/PagePreview.js';
export {
  cachedPreview,
  PreviewHost,
  type PreviewJob,
  requestPreview,
  resetPreviews,
} from '../components/PreviewQueue.js';
export {
  CanvasEditorLayout,
  type CanvasEditorLayoutProps,
  SIDEBAR_FONT_SIZES,
} from '../layouts/index.js';
export { useAnnounce } from '../hooks/useAnnounce.js';
export { useIsCanvasMobile } from '../hooks/useIsCanvasMobile.js';
export { type InitialPageDef, readInitialDocument } from '../hooks/usePageManager.js';
