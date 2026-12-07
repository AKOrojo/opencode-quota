import type { GoogleAccount, GoogleQuotaFlavor } from "./google-oauth-quota.js";
import type { GoogleAgyAuthSourceKey, GoogleAgyQuotaBucket, GoogleAgyQuotaSummaryResponse } from "./types.js";
export declare const AGY_AUTH_KEYS: readonly ["google", "google-agy", "opencode-agy-auth", "google-agy-auth", "agy", "antigravity-acp"];
type AgyAccount = GoogleAccount<GoogleAgyAuthSourceKey>;
export declare const AGY_FLAVOR: GoogleQuotaFlavor<GoogleAgyAuthSourceKey, GoogleAgyQuotaSummaryResponse, GoogleAgyQuotaBucket>;
/** Gemini before Claude/GPT before other families, then weekly before 5h. */
export declare function compareAgyBuckets(left: GoogleAgyQuotaBucket, right: GoogleAgyQuotaBucket): number;
/**
 * Rows of the grouped summary, or of the top-level buckets when no group has a
 * usable row. Duplicate rows keep the most constrained one. Only the account's source key and
 * email are read, so a source without a login of its own (the Antigravity CLI) can use it too.
 */
export declare function toAgyBuckets(response: GoogleAgyQuotaSummaryResponse, account: Pick<AgyAccount, "sourceKey" | "email">): GoogleAgyQuotaBucket[];
export {};
