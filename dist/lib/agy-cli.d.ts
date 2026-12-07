/**
 * Antigravity CLI quota: the numbers the `agy` CLI's own `usage` command reports.
 *
 * Google AGY quota normally comes from an OpenCode login and the companion plugin's OAuth
 * client. A user who signed in with the Antigravity CLI itself has that login in the CLI and not
 * in OpenCode, so there is nothing here to read. The CLI is then asked for its own numbers:
 * `agy usage --json` prints the same grouped weekly and five-hour buckets the quota API answers
 * with. The CLI's sign-in stays its own: this runs the CLI's own command, never reads its
 * credentials and never sends it a prompt.
 *
 * No shell is involved, so only a native `agy` program is run (not a `.cmd` or `.ps1` shim), and
 * the command's own error text is never shown: a local program can print anything into it.
 */
import type { ErrorFacts } from "../core/errors.js";
import type { GoogleAgyQuotaBucket } from "./types.js";
export declare const AGY_CLI_COMMAND = "agy";
/** The CLI's own command, in its machine-readable form. */
export declare const AGY_CLI_USAGE_ARGS: readonly ["usage", "--json"];
export type AgyCliResult = {
    success: true;
    buckets: GoogleAgyQuotaBucket[];
} | {
    success: false;
    error: string;
    facts?: ErrorFacts;
};
/** The Antigravity CLI's own quota buckets, or why it has none. */
export declare function queryAgyCliQuota(options?: {
    requestTimeoutMs?: number;
}): Promise<AgyCliResult>;
