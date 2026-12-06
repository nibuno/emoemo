import { captureException } from "./errorReporter";
import { COLOR_OPTIONS, FONTS } from "../constants";
import { isMotionEffect, type MotionEffect } from "./textMotions";

interface SuggestOptions {
  signal?: AbortSignal;
  includeMotion?: boolean;
}

export type AutoStyleResult = {
  colorIndex: number;
  fontIndex: number;
  reason?: string;
  motion?: MotionEffect;
};

const TIMEOUT_MS = 10_000;

function isIntInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

class ExpectedAutoStyleError extends Error {}

export async function fetchAutoStyle(text: string, options: SuggestOptions = {}): Promise<AutoStyleResult> {
  try {
    return await requestAutoStyle(text, options);
  } catch (error) {
    const cancelled = error instanceof Error
      && (error.name === "TimeoutError" || error.name === "AbortError");
    if (!cancelled && !(error instanceof ExpectedAutoStyleError) && !options.signal?.aborted) {
      captureException(error, "autoStyle");
    }
    throw error;
  }
}

async function requestAutoStyle(
  text: string,
  { signal, includeMotion }: SuggestOptions,
): Promise<AutoStyleResult> {
  const endpoint = import.meta.env.VITE_AUTO_STYLE_ENDPOINT;
  if (!endpoint) {
    throw new Error("VITE_AUTO_STYLE_ENDPOINT is not set");
  }

  const signals = [AbortSignal.timeout(TIMEOUT_MS)];
  if (signal) signals.push(signal);
  const merged = AbortSignal.any(signals);

  const res = await fetch(`${endpoint.replace(/\/$/, "")}/suggest`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(includeMotion ? { text, includeMotion: true } : { text }),
    signal: merged,
  });

  if ([408, 429, 504].includes(res.status)) {
    throw new ExpectedAutoStyleError(`AutoStyle endpoint returned ${res.status}`);
  }
  if (!res.ok) {
    throw new Error(`AutoStyle endpoint returned ${res.status}`);
  }

  const data: unknown = await res.json();
  if (!data || typeof data !== "object") {
    throw new Error("Invalid response shape");
  }

  const obj = data as Record<string, unknown>;
  if (
    !isIntInRange(obj.colorIndex, 0, COLOR_OPTIONS.length - 1) ||
    !isIntInRange(obj.fontIndex, 0, FONTS.length - 1)
  ) {
    throw new Error("Invalid index in response");
  }

  const result: AutoStyleResult = {
    colorIndex: obj.colorIndex,
    fontIndex: obj.fontIndex,
  };
  if (includeMotion && isMotionEffect(obj.motion)) result.motion = obj.motion;
  if (typeof obj.reason === "string") {
    result.reason = obj.reason;
  }
  return result;
}
