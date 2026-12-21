import { formatVersion } from '../domain/version';

/** App version in the bottom-left corner; decorative, never blocks clicks. */
export function VersionLabel() {
  return (
    <div className="version-label" aria-hidden="true">
      {formatVersion(__APP_VERSION__)}
    </div>
  );
}
