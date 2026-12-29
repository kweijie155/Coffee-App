// App behaviour that isn't coffee. Coffee numbers live in
// docs/knowledge-bank/data/*.json (CLAUDE.md).

// Remind K to export after this many days.
export const BACKUP_REMINDER_DAYS = 7;

// Forget "Machine on" after this long, in case K never tapped "Machine off".
export const MACHINE_ON_FORGET_HOURS = 8;

// Ignore Lever down this soon after Lever up, so a double tap doesn't end the
// shot. No real shot is this short.
export const TIMER_STOP_GUARD_MS = 2000;

// How long a phone that can vibrate does so for one tap: a click, not a buzz.
export const TAP_MS = 8;

// How long an Undo button stays on screen.
export const UNDO_MS = 10_000;

// Shots shorter than their time window get a way back to the timer from the
// form, in case Lever down was tapped by mistake. After this long it is no help.
export const KEEP_TIMING_MS = 60_000;

// How many of a bag's last shots the map on Dial in shows. With more, the line that
// joins them can't be followed.
export const MAP_SHOTS = 8;
// How many days the picture on top of History looks back, with today.
export const LAST_DAYS = 14;

// Where K gets a key to Claude, limits what it can cost, and puts the helper (the
// folder helper) on a Cloudflare account.
export const CLAUDE_KEYS = 'https://platform.claude.com/keys/api-keys';
export const CLAUDE_LIMIT = 'https://platform.claude.com/spending/spend-limits';
export const HELPER_GUIDE = 'https://github.com/kweijie155/Coffee-App/tree/main/helper#readme';
export const HELPER_DEPLOY = 'https://deploy.workers.cloudflare.com/?url=https://github.com/kweijie155/Coffee-App/tree/main/helper';

// The shape of the export file. Raise it, and add a step to migrate() in
// src/storage/backup.ts, whenever a store changes shape.
export const SCHEMA_VERSION = 7;

declare const __APP_VERSION__: string; // set in vite.config.ts from package.json
export const APP_VERSION = __APP_VERSION__;
