import type { YomiReader } from "../types/yomi";
import yomiUrl from "../assets/yomi.bin?url";
import { createYomiReader } from "./yomi";

let loading: Promise<YomiReader> | null = null;

async function fetchReader(): Promise<YomiReader> {
  const response = await fetch(yomiUrl);
  if (!response.ok || !response.body) throw new Error(`読みのモデルを取得できませんでした: ${response.status}`);
  const unpacked = response.body.pipeThrough(new DecompressionStream("gzip"));
  return createYomiReader(await new Response(unpacked).arrayBuffer());
}

/** 漢字の読みのモデル（約0.5MB）を読み込む。2回目からは同じものを返し、失敗したら次の呼び出しでやり直す */
export function loadYomiReader(): Promise<YomiReader> {
  loading ??= fetchReader().catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}
