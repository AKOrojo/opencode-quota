/**
 * OpenCode Free: whether the free models are usable right now, learned only from turns the user
 * already ran. There is no remaining-quota number for this tier, so this provider emits a status
 * row instead of a percentage — never an invented "100% left".
 */
import { freeLaneStatus, isFreeModel, readFreeLane, } from "../lib/free-lane.js";
const FREE_ROW = {
    key: "availability",
    label: "Free models",
    type: "status",
    method: "local_estimation",
    authority: "locally_derived",
    prominence: "primary",
};
function statusRow(text) {
    return { ...FREE_ROW, text };
}
/** Row keys allow only `[A-Za-z0-9_-]` inside dotted segments, so fold the model id into that. */
function modelRowKey(model) {
    const safe = model.replace(/[^A-Za-z0-9_-]+/gu, "-").slice(0, 120);
    return `model.${safe || "unknown"}`;
}
function verdictWord(verdict) {
    switch (verdict) {
        case "available":
            return "Available";
        case "throttled":
            return "Rate limited";
        case "blocked":
            return "Blocked";
        case "unknown":
            return "Window ended";
    }
}
export const opencodeFreeProvider = {
    id: "opencode-free",
    // No account, no network: the verdict comes from events the server already received.
    cachePolicy: { kind: "account-neutral" },
    async isAvailable() {
        return true;
    },
    matchesCurrentModel(model) {
        return isFreeModel(model);
    },
    async fetch() {
        const snapshot = readFreeLane();
        const rows = [statusRow(freeLaneStatus(snapshot))];
        for (const observation of snapshot.observations.slice(0, 5)) {
            rows.push({
                ...FREE_ROW,
                key: modelRowKey(observation.model),
                label: observation.model.split("/").pop() ?? observation.model,
                text: verdictWord(observation.verdict),
                prominence: "supplementary",
            });
        }
        return {
            attempted: true,
            accounts: [{ name: "OpenCode Free", rows, errors: [] }],
            debug: [
                { key: "free_lane_verdict", value: snapshot.verdict },
                { key: "free_lane_observations", value: String(snapshot.observations.length) },
            ],
        };
    },
};
//# sourceMappingURL=opencode-free.js.map