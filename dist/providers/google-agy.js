import { queryAgyCliQuota } from "../lib/agy-cli.js";
import { AGY_AUTH_KEYS, AGY_FLAVOR, compareAgyBuckets } from "../lib/google-agy.js";
import { googleLoginsIdentity, readGoogleLogins } from "../lib/google-oauth-quota.js";
import { isAnyProviderIdAvailable } from "../lib/provider-availability.js";
import { parseProviderModelRef } from "../lib/provider-model-matching.js";
import { failedAccount, FIVE_HOUR, keySlug, quotaRow, WEEKLY, } from "./contract.js";
import { fetchGoogleProviderQuota, isGoogleProviderAvailable, remainingCount, } from "./google-oauth-provider.js";
function formatFamilyLabel(family) {
    if (family === "Gemini Models")
        return "Gemini";
    if (family === "Claude and GPT models")
        return "Claude/GPT";
    return family;
}
/**
 * `<family>.<window>`, for example `claude_gpt.weekly`, labelled "Claude/GPT Weekly", with the
 * remaining count when AGY gives one (AGY does not name its unit). The row key is the same for
 * every source, so a row keeps its id, and the user's settings for it, whichever source answered.
 */
function agyRow(bucket, method = "remote_api") {
    const family = formatFamilyLabel(bucket.family);
    const familyKey = keySlug(family);
    if (!familyKey)
        return undefined;
    const slot = bucket.window === "weekly" ? WEEKLY : FIVE_HOUR;
    const remaining = remainingCount(bucket.remainingAmount, "unit");
    return {
        ...quotaRow({
            key: `${familyKey}.${slot.key}`,
            label: `${family} ${slot.label}`,
            window: slot.window,
            percentRemaining: bucket.percentRemaining,
            resetsAt: bucket.resetTimeIso,
        }),
        ...(remaining ? { remaining } : {}),
        method,
    };
}
const AGY_PROVIDER = {
    quota: AGY_FLAVOR,
    compareBuckets: compareAgyBuckets,
    row: agyRow,
};
/**
 * The Antigravity CLI's own numbers, when `providers.google-agy.agyCliSource` is on. It is a
 * separate account, named for its source, so its numbers are never read as an OpenCode login's.
 */
const AGY_CLI_ACCOUNT = "Google AGY (Antigravity CLI)";
async function fetchAgyCliQuota(ctx) {
    const result = await queryAgyCliQuota({
        requestTimeoutMs: ctx.config?.requestTimeoutMsConfigured
            ? ctx.config.requestTimeoutMs
            : undefined,
    });
    if (!result.success) {
        return {
            attempted: true,
            accounts: [failedAccount(AGY_CLI_ACCOUNT, result.error, result.facts)],
            debug: [{ key: "agy_cli_source", value: "failed" }],
        };
    }
    return {
        attempted: true,
        accounts: [
            {
                name: AGY_CLI_ACCOUNT,
                rows: result.buckets.flatMap((bucket) => agyRow(bucket, "local_cli") ?? []),
                errors: [],
            },
        ],
        debug: [{ key: "agy_cli_source", value: "ready" }],
    };
}
/** An AGY runtime id, or an opencode-antigravity-auth model (`google/antigravity-…`). */
function isAgyModel(model) {
    const { providerId, modelId } = parseProviderModelRef(model);
    if (providerId === "google")
        return modelId.startsWith("antigravity-");
    return AGY_AUTH_KEYS.includes(providerId);
}
const AGY_BRIDGE_IDS = ["antigravity-acp", "agy"];
async function isAgyBridgeAvailable(ctx) {
    return await isAnyProviderIdAvailable({
        ctx,
        candidateIds: AGY_BRIDGE_IDS,
        fallbackOnError: false,
    });
}
async function shouldUseAgyCliSource(ctx) {
    return Boolean(ctx.config?.googleAgyCliSource) || (await isAgyBridgeAvailable(ctx));
}
export const googleAgyProvider = {
    id: "google-agy",
    cachePolicy: {
        kind: "resolved-auth",
        resolveIdentity: async (ctx) => {
            // The CLI reports no account of its own, so its rows cannot be told apart from another
            // account's after a sign-out or a switch. With the source on, no identity is claimed and
            // the rows stay in memory, as the store keeps rows whose account can't be told safely.
            if (await shouldUseAgyCliSource(ctx))
                return null;
            return await googleLoginsIdentity(AGY_FLAVOR, await readGoogleLogins(AGY_FLAVOR, ctx.locationDirectory));
        },
    },
    async isAvailable(ctx) {
        // The Antigravity CLI's own sign-in is a source of AGY quota too, when the settings ask for
        // it or when an Antigravity ACP/CLI bridge provider is active in OpenCode.
        if (await shouldUseAgyCliSource(ctx))
            return true;
        return await isGoogleProviderAvailable(AGY_PROVIDER, ctx);
    },
    matchesCurrentModel: isAgyModel,
    async fetch(ctx) {
        const logins = await fetchGoogleProviderQuota(AGY_PROVIDER, ctx);
        // The CLI is only asked when OpenCode's own logins have no quota number to show, so a login
        // that already reports one is not answered twice.
        if (logins.accounts.some((account) => account.rows.some((row) => row.type === "quota"))) {
            return logins;
        }
        if (!(await shouldUseAgyCliSource(ctx)))
            return logins;
        const cli = await fetchAgyCliQuota(ctx);
        return {
            attempted: logins.attempted || cli.attempted,
            accounts: [...logins.accounts, ...cli.accounts],
            debug: [...logins.debug, ...cli.debug],
        };
    },
};
//# sourceMappingURL=google-agy.js.map