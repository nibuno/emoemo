export function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  // click() の直後に revoke すると、ダウンロードが始まる前に URL が無効になって
  // 失敗するブラウザがある。解放はイベントループを1周させてから行う。
  setTimeout(() => { URL.revokeObjectURL(url); }, 0);
}
