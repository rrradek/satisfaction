/** Formats a semver string for display: drops a trailing `.0` (`1.1.0` → `1.1`, `1.1.1` stays). */
export function formatVersion(version: string): string {
  return version.replace(/\.0$/, '');
}
