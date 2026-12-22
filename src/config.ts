// App behaviour that isn't coffee. Coffee numbers live in
// docs/knowledge-bank/data/*.json (CLAUDE.md).

// Remind K to export after this many days.
export const BACKUP_REMINDER_DAYS = 7;

// Forget "Machine on" after this long, in case K never tapped "Machine off".
export const MACHINE_ON_FORGET_HOURS = 8;

// Ignore a second tap on the shot timer this soon after the first, so a double
// tap on Lever up isn't logged as the first drip.
export const TIMER_TAP_GUARD_MS = 500;

// The shape of the export file. Raise it, and add a step to migrate() in
// src/storage/backup.ts, whenever a store changes shape.
export const SCHEMA_VERSION = 2;

declare const __APP_VERSION__: string; // set in vite.config.ts from package.json
export const APP_VERSION = __APP_VERSION__;
