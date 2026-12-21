import type { CSSProperties } from 'react';
import { formatVersion } from '../domain/version';

/**
 * App version in the bottom-left corner; decorative, never blocks clicks.
 * `color` overrides the default token, e.g. on the coloured `done` background.
 */
export function VersionLabel({ color }: { color?: string }) {
  const style: CSSProperties | undefined = color ? { color, opacity: 0.7 } : undefined;
  return (
    <div className="version-label" aria-hidden="true" style={style}>
      {formatVersion(__APP_VERSION__)}
    </div>
  );
}
