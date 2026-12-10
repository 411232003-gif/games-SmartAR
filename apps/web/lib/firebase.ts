import { env } from "./env";

/**
 * OPTIONAL Firestore integration — deliberately implemented over the
 * Firestore REST API so the heavy Firebase SDK is never bundled.
 *
 * When env vars are absent every function no-ops; nothing else in the app
 * depends on this module.
 */

const configured = Boolean(env.firebaseApiKey && env.firebaseProjectId);
const base = configured
  ? `https://firestore.googleapis.com/v1/projects/${env.firebaseProjectId}/databases/(default)/documents`
  : "";

export const firestoreStatus = {
  configured,
  enabled: configured && env.firestoreEnabled,
};

/** Write a lightweight telemetry event (e.g. match_started ping). */
export async function writeTelemetry(
  collection: string,
  doc: Record<string, string | number | boolean>
) {
  if (!firestoreStatus.enabled) return false;
  try {
    const fields = Object.fromEntries(
      Object.entries(doc).map(([k, v]) => [
        k,
        typeof v === "number"
          ? { doubleValue: v }
          : typeof v === "boolean"
          ? { booleanValue: v }
          : { stringValue: String(v) },
      ])
    );
    const res = await fetch(`${base}/${collection}?key=${env.firebaseApiKey}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fields }),
    });
    return res.ok;
  } catch {
    return false;
  }
}
