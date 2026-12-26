import { useCallback, useRef } from "react";

const LOGO_ANIMATIONS: [Keyframe[], KeyframeAnimationOptions][] = [
  [
    [{ transform: 'scale(1)' }, { transform: 'scale(0.88)' }, { transform: 'scale(1.04)' }, { transform: 'scale(1)' }],
    { duration: 250, easing: 'ease-in-out' },
  ],
  [
    [{ transform: 'rotate(0)' }, { transform: 'rotate(-8deg)' }, { transform: 'rotate(8deg)' }, { transform: 'rotate(-4deg)' }, { transform: 'rotate(4deg)' }, { transform: 'rotate(0)' }],
    { duration: 400, easing: 'ease-in-out' },
  ],
  [
    [{ transform: 'translateY(0)' }, { transform: 'translateY(-12px)' }, { transform: 'translateY(0)' }, { transform: 'translateY(-5px)' }, { transform: 'translateY(0)' }],
    { duration: 400, easing: 'ease-in-out' },
  ],
  [
    [{ transform: 'rotate(0) scale(1)' }, { transform: 'rotate(360deg) scale(1.05)' }, { transform: 'rotate(360deg) scale(1)' }],
    { duration: 500, easing: 'ease-in-out' },
  ],
];

const RAPID_CLICK_INTERVAL_MS = 400;
const RAPID_CLICKS_FOR_RAIN = 5;

export function useLogoAnimation(startEmojiRain: () => Promise<void>) {
  const logoRef = useRef<HTMLButtonElement>(null);
  const animIndexRef = useRef(0);
  const clickCountRef = useRef(0);
  const rapidClickCountRef = useRef(0);
  const lastClickTimeRef = useRef(0);

  const playEscapeAnimation = useCallback(() => {
    const el = logoRef.current;
    if (!el) return;
    // 画面外にすっ飛んでいって、しれっと戻ってくる
    const angle = Math.random() * Math.PI * 2;
    const distance = Math.max(window.innerWidth, window.innerHeight);
    const tx = Math.cos(angle) * distance;
    const ty = Math.sin(angle) * distance;
    el.animate(
      [
        { transform: 'translate(0, 0) rotate(0) scale(1)', opacity: 1 },
        { transform: `translate(${tx}px, ${ty}px) rotate(720deg) scale(0.1)`, opacity: 0, offset: 0.4 },
        { transform: `translate(${tx}px, ${ty}px) rotate(720deg) scale(0)`, opacity: 0, offset: 0.6 },
        { transform: 'translate(0, -20px) rotate(0) scale(1.1)', opacity: 1, offset: 0.85 },
        { transform: 'translate(0, 0) rotate(0) scale(1)', opacity: 1 },
      ],
      { duration: 1500, easing: 'ease-in-out' }
    );
  }, []);

  const handleLogoClick = useCallback(() => {
    // 素早く5連打で絵文字の雨
    const now = performance.now();
    rapidClickCountRef.current = now - lastClickTimeRef.current < RAPID_CLICK_INTERVAL_MS
      ? rapidClickCountRef.current + 1
      : 1;
    lastClickTimeRef.current = now;
    if (rapidClickCountRef.current >= RAPID_CLICKS_FOR_RAIN) {
      rapidClickCountRef.current = 0;
      void startEmojiRain();
    }

    // 通算10回ごとに発動
    clickCountRef.current++;
    if (clickCountRef.current >= 10) {
      clickCountRef.current = 0;
      playEscapeAnimation();
      return;
    }

    const [keyframes, options] = LOGO_ANIMATIONS[animIndexRef.current % LOGO_ANIMATIONS.length];
    animIndexRef.current++;
    logoRef.current?.animate(keyframes, options);
  }, [playEscapeAnimation, startEmojiRain]);

  return { logoRef, handleLogoClick };
}
