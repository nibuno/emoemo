import type { AnalyticsEventParams } from "../types/analytics";

export function trackEvent<Name extends keyof AnalyticsEventParams>(
  name: Name,
  params: AnalyticsEventParams[Name],
): void {
  const endpoint = import.meta.env.VITE_ANALYTICS_ENDPOINT;
  if (!endpoint || navigator.doNotTrack === "1" ||
      ("globalPrivacyControl" in navigator && navigator.globalPrivacyControl === true)) return;

  try {
    // A string beacon uses text/plain and works across origins without a preflight.
    navigator.sendBeacon(endpoint, JSON.stringify({ name, ...params }));
  } catch {
    // Analytics is best effort, including when the browser blocks the request.
  }
}
