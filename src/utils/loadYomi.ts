import type { YomiReader } from "../types/yomi";
import yomiUrl from "../assets/yomi.bin?url";
import { createYomiReader } from "./yomi";

let loading: Promise<YomiReader> | null = null;

async function fetchReader(): Promise<YomiReader> {
  const response = await fetch(yomiUrl);
  if (!response.ok) throw new Error(`読みのモデルを取得できませんでした: ${response.status}`);
  const file = await response.blob();
  const [first, second] = new Uint8Array(await file.slice(0, 2).arrayBuffer());
  // 配信サーバーが Content-Encoding を付けると、ブラウザが先に展開する。gzip の印があるときだけ展開する
  const isGzip = first === 0x1f && second === 0x8b;
  const unpacked = isGzip ? new Response(file.stream().pipeThrough(new DecompressionStream("gzip"))) : file;
  return createYomiReader(await unpacked.arrayBuffer());
}

/** 漢字の読みのモデル（約0.5MB）を読み込む。2回目からは同じものを返し、失敗したら次の呼び出しでやり直す */
export function loadYomiReader(): Promise<YomiReader> {
  loading ??= fetchReader().catch((error: unknown) => {
    loading = null;
    throw error;
  });
  return loading;
}
