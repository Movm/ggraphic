// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The other people's cursors over a board: a DOM overlay above the scene that never takes a
 * pointer event. A cursor inside the viewport is an arrow with the person's name; one outside it is
 * an arrow on the nearest edge pointing the way, so a collaborator off screen can be found.
 */

import { type Camera, type Size, worldToScreen } from './camera.js';

import type { RemoteCursor } from './presence.js';
import type { CSSProperties } from 'react';

/** How far from the viewport edge an off-screen indicator sits, in px. */
const EDGE_INSET = 14;

export interface RemoteCursorsLayerProps {
  cursors: readonly RemoteCursor[];
  camera: Camera;
  size: Size;
}

const label: CSSProperties = {
  position: 'absolute',
  left: 14,
  top: 14,
  padding: '1px 6px',
  borderRadius: 8,
  fontSize: 12,
  lineHeight: '16px',
  color: '#ffffff',
  whiteSpace: 'nowrap',
  maxWidth: 160,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
};

function Arrow({ color, rotate = 0 }: { color: string; rotate?: number }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      style={{ transform: `rotate(${rotate}rad)`, overflow: 'visible' }}
      aria-hidden="true"
    >
      <path
        d="M1 1 L14 6 L8 8 L6 14 Z"
        fill={color}
        stroke="#ffffff"
        strokeWidth="1"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function RemoteCursorsLayer({ cursors, camera, size }: RemoteCursorsLayerProps) {
  return (
    <div
      data-testid="remote-cursors"
      aria-hidden="true"
      style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'hidden' }}
    >
      {cursors.map((cursor) => {
        const at = worldToScreen(camera, cursor);
        const inside = at.x >= 0 && at.y >= 0 && at.x <= size.width && at.y <= size.height;
        if (inside) {
          return (
            <div
              key={cursor.clientId}
              data-testid={`remote-cursor-${cursor.clientId}`}
              style={{ position: 'absolute', left: at.x, top: at.y }}
            >
              <Arrow color={cursor.color} />
              <span style={{ ...label, background: cursor.color }}>{cursor.userName}</span>
            </div>
          );
        }
        // The indicator sits where the line from the viewport's centre to the cursor leaves it.
        const cx = size.width / 2;
        const cy = size.height / 2;
        const dx = at.x - cx;
        const dy = at.y - cy;
        const scale = Math.min(
          (cx - EDGE_INSET) / Math.max(Math.abs(dx), 1e-9),
          (cy - EDGE_INSET) / Math.max(Math.abs(dy), 1e-9)
        );
        return (
          <div
            key={cursor.clientId}
            data-testid={`remote-cursor-edge-${cursor.clientId}`}
            style={{ position: 'absolute', left: cx + dx * scale, top: cy + dy * scale }}
          >
            {/* The arrow art points down-right (0.4 rad off the x axis): turn it to the cursor. */}
            <Arrow color={cursor.color} rotate={Math.atan2(dy, dx) - 0.4} />
            {/* The name stays inside the viewport: on the near side of the arrow. */}
            <span
              style={{
                ...label,
                background: cursor.color,
                ...(dx > 0 ? { left: -2, transform: 'translateX(-100%)' } : {}),
                ...(dy > 0 ? { top: -22 } : {}),
              }}
            >
              {cursor.userName}
            </span>
          </div>
        );
      })}
    </div>
  );
}
