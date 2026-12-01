import type { AnalyticsEventParams } from "../types/analytics";

export function trackEvent<Name extends keyof AnalyticsEventParams>(
  name: Name,
  params: AnalyticsEventParams[Name],
): void {
  if (!import.meta.env.VITE_GA_MEASUREMENT_ID) return;
  window.gtag?.("event", name, params);
}
