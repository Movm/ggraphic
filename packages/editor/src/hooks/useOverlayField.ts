// SPDX-License-Identifier: AGPL-3.0-only
import { useCallback, useEffect, useRef } from 'react';

import { captureFocusOrigin, returnFocus } from '../utils/editorFocus.js';
import { followStage } from '../utils/followStage.js';

import type Konva from 'konva';

export interface OverlayFieldSession {
  /** The field, created and styled by the caller; the session appends and removes it. */
  field: HTMLTextAreaElement | HTMLInputElement;
  stage: Konva.Stage;
  /** Lays the field over its text; run on open and whenever the stage moves. */
  place: () => void;
  /** Writes what was typed and leaves edit mode. Runs on blur, never after the node unmounted. */
  commit: () => void;
}

/**
 * An edit field on `document.body` over a canvas node's text (sticky note, section title,
 * badges). A session ends exactly once:
 *
 * - on blur, it commits;
 * - when the node unmounts (undo, a remote delete, the element removed in any other way), it is
 *   discarded: nothing is written to an element that is gone, and no empty field stays behind
 *   (#237).
 *
 * Either way the field and its stage follower are removed and focus goes back to where the edit
 * began. Opening a field while one is open lets the old one end through its own blur.
 */
export function useOverlayField(): (session: OverlayFieldSession) => void {
  const discardRef = useRef<(() => void) | null>(null);
  useEffect(() => () => discardRef.current?.(), []);

  return useCallback((session: OverlayFieldSession) => {
    const { field, stage, place, commit } = session;
    const origin = captureFocusOrigin(stage.container());
    document.body.appendChild(field);
    place();
    const stopFollowing = followStage(stage, place);

    let open = true;
    const end = (write: boolean) => {
      if (!open) return;
      open = false;
      field.removeEventListener('blur', onBlur);
      if (discardRef.current === discard) discardRef.current = null;
      stopFollowing();
      if (write) commit();
      field.remove();
      returnFocus(origin);
    };
    const onBlur = () => end(true);
    const discard = () => end(false);

    field.addEventListener('blur', onBlur);
    discardRef.current = discard;
    field.focus();
    field.select();
  }, []);
}
