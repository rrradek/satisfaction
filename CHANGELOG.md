# Changelog

## [1.1.3] - 2026-12-22

- The focus reminder flash is a soft glow from the window edges, two pulses of 2 s (spec §10, T27 / #99).
- The flash disappears at once on pause or when the session ends, and does not start in a hidden window.
- A quick pause and resume right after the bowl no longer repeats the bowl or the flash.
- The flash also shows with the calendar open, and switching screens neither repeats nor cuts it.

## [1.1.2] - 2026-12-21

- The edge of the window flashes twice in the project color together with each focus reminder bowl (spec §10, T26 / #84).

## [1.1] - 2026-12-21

- Sessions and breaks from the timer are appended to the shared Radek Lab `focus_sessions` table, with an offline queue and a status line in the calendar summary (spec §24, T24 / #74).
- The app version is shown in the bottom-left corner.
- Added this changelog.

## [1.0] - 2026-12-20

- First usable version: timer with sessions, breaks and reminders; projects; history in IndexedDB; calendar with day, week and month views and the entry edit panel; backup export and import; installable offline PWA.
