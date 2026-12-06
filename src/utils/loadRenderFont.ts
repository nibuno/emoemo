/** Web フォントが取得できないときも、プレビューと書き出しで同じ書体を使う。 */
export async function loadRenderFont(family: string, size: number, text: string): Promise<string> {
  try {
    await document.fonts.load(`700 ${size}px ${family}`, text);
    return family;
  } catch {
    return `${family}, sans-serif`;
  }
}
