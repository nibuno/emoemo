import { COLOR_OPTIONS } from "../constants";

interface CheckFeedbackOptions {
  peak: number;
  duration: number;
  distance: number;
}

/** チェックが付く位置から、文字色のタイルを6方向へ飛ばす。 */
export function playCheckFeedback(check: HTMLElement, { peak, duration, distance }: CheckFeedbackOptions) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  check.animate([
    { transform: "scale(0)" },
    { transform: `scale(${peak})`, offset: 0.6 },
    { transform: "scale(1)" },
  ], { duration, easing: "ease-out" });

  const count = 6;
  for (let index = 0; index < count; index++) {
    const angle = 2 * Math.PI * index / count - Math.PI / 2;
    const x = Math.cos(angle) * distance;
    const y = Math.sin(angle) * distance;
    const spin = index % 2 === 0 ? 135 : -135;
    const tile = document.createElement("span");
    tile.className = "pointer-events-none absolute top-1/2 left-1/2 -mt-[3.5px] -ml-[3.5px] size-[7px] rounded-[2px] motion-reduce:hidden";
    tile.style.backgroundColor = COLOR_OPTIONS[1 + index].value;
    tile.setAttribute("aria-hidden", "true");
    check.appendChild(tile);
    const animation = tile.animate([
      { transform: "scale(0)", opacity: 0 },
      { transform: `translate(${x * 0.7}px, ${y * 0.7}px) rotate(${spin / 2}deg)`, opacity: 1, offset: 0.4 },
      { transform: `translate(${x}px, ${y + 6}px) rotate(${spin}deg) scale(.4)`, opacity: 0 },
    ], { duration: 620, easing: "cubic-bezier(.2,.7,.3,1)" });
    animation.onfinish = animation.oncancel = () => tile.remove();
  }
}
