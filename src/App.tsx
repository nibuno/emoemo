import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import "./App.css";
import SiteHeader from "./components/SiteHeader";
import SiteFooter from "./components/SiteFooter";
import Section from "./components/Section";
import MotionPicker from "./components/MotionPicker";
import TextInput from "./components/TextInput";
import ColorPanel from "./components/ColorPanel";
import PreviewGrid from "./components/PreviewGrid";
import ThemePreview from "./components/ThemePreview";
import GifFrames from "./components/GifFrames";
import MainPreview from "./components/MainPreview";
import GifControls, { type TempoOption } from "./components/GifControls";
import ModeSwitcher, { type CreationMode } from "./components/ModeSwitcher";
import DownloadButton from "./components/DownloadButton";
import EmojiNameField from "./components/EmojiNameField";
import EmojiRain from "./components/EmojiRain";
import { trackEvent } from "./utils/analytics";
import { loadRenderFont } from "./utils/loadRenderFont";
import { renderTextToCanvas } from "./utils/textRenderer";
import { captureException } from "./utils/errorReporter";
import { renderAnimatedGif } from "./utils/gifRenderer";
import { renderSavedEmoji } from "./utils/emojiImage";
import { addEmojiToHistory, emojiKey, loadEmojiHistory } from "./utils/emojiHistory";
import { loadBackground, saveBackground } from "./utils/backgroundPreference";
import { safeFileName } from "./utils/fileName";
import { emojiNameFromField } from "./utils/emojiName";
import { useMotionPreview } from "./hooks/useMotionPreview";
import { MOTION_PRESETS, isMotionEffect, type MotionEffect } from "./utils/textMotions";
import { useEmojiName } from "./hooks/useEmojiName";
import { useAutoStyle } from "./hooks/useAutoStyle";
import { useGifPlayback } from "./hooks/useGifPlayback";
import { useImageColumnHeight } from "./hooks/useImageColumnHeight";
import { BACKGROUND_COLORS, CANVAS_SIZE, COLOR_OPTIONS, FONTS, MAX_GIF_FRAMES } from "./constants";
import type { BackgroundMode } from "./types";
import type { GifFrame } from "./types/gif";
import type { EmojiDrop, SavedEmoji, SavedEmojiFrame } from "./types/emojiRain";

const DEFAULT_GIF_FRAME: GifFrame = {
  text: "",
  textColor: "#000000",
  fontIndex: 0,
};
const TEMPO_OPTIONS: readonly TempoOption[] = [
  { label: "はやい", delay: 450 },
  { label: "ふつう", delay: 1000 },
  { label: "ゆっくり", delay: 1500 },
];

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
const RAIN_DROP_COUNT = 40;
const MAX_RAIN_DROPS = 200;
const MAX_RAIN_KINDS = 10;
const SAMPLE_EMOJI_TEXT = "emo\nemo";

function randomBetween(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function pickRandom<T>(items: readonly T[]): T {
  return items[Math.floor(Math.random() * items.length)];
}

function shuffle<T>(items: readonly T[]): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function toSavedFrame(frame: GifFrame): SavedEmojiFrame {
  return {
    text: frame.text,
    fontFamily: FONTS[frame.fontIndex].value,
    textColor: frame.textColor,
  };
}

/** いま作っている絵文字。テキストが空なら null */
function toSavedEmoji(
  mode: "image" | MotionEffect | "gif",
  frames: GifFrame[],
  selectedFrame: GifFrame,
  frameDelay: number,
  background: BackgroundMode,
): SavedEmoji | null {
  const filledFrames = frames.filter((frame) => frame.text.trim());
  if (mode === "gif" && filledFrames.length >= 2) {
    return { kind: "gif", frames: filledFrames.map(toSavedFrame), frameDelay, background };
  }
  const frame = mode === "gif" ? filledFrames[0] : selectedFrame;
  if (!frame?.text.trim()) return null;
  return { kind: isMotionEffect(mode) ? mode : "image", frame: toSavedFrame(frame), background };
}

function createSampleEmojis(): SavedEmoji[] {
  return COLOR_OPTIONS.map((color) => ({
    kind: "image",
    frame: {
      text: SAMPLE_EMOJI_TEXT,
      fontFamily: pickRandom(FONTS).value,
      textColor: color.value,
    },
  }));
}

function createEmojiDrops(startId: number, sources: string[]): EmojiDrop[] {
  return Array.from({ length: RAIN_DROP_COUNT }, (_, i) => ({
    id: startId + i,
    src: pickRandom(sources),
    left: randomBetween(0, 100),
    size: randomBetween(32, 64),
    duration: randomBetween(2000, 3500),
    delay: randomBetween(0, 1500),
    drift: randomBetween(-80, 80),
    spin: randomBetween(-360, 360),
  }));
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error("PNGを作れませんでした"));
      }
    }, "image/png");
  });
}

function downloadBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  // click() の直後に revoke すると、ダウンロードが始まる前に URL が無効になって
  // 失敗するブラウザがある。解放はイベントループを1周させてから行う。
  setTimeout(() => { URL.revokeObjectURL(url); }, 0);
}

function App() {
  const [creationMode, setCreationMode] = useState<CreationMode>("text");
  const [motion, setMotion] = useState<MotionEffect>("bounce");
  const mode = creationMode === "sequence" ? "gif" : creationMode === "motion" ? motion : "image";
  const { columnRef, imageColumnHeight, imageLayout } = useImageColumnHeight(creationMode === "text");
  const [background, setBackground] = useState(() => loadBackground());
  const backgroundColor = BACKGROUND_COLORS[background];
  const [frames, setFrames] = useState<GifFrame[]>([{ ...DEFAULT_GIF_FRAME }]);
  const [selectedFrameIndex, setSelectedFrameIndex] = useState(0);
  const [tempoIndex, setTempoIndex] = useState(1);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const selectedFrame = frames[selectedFrameIndex] ?? frames[0] ?? DEFAULT_GIF_FRAME;
  const { text, textColor, fontIndex: selectedFontIndex } = selectedFrame;
  const gifPlayback = useGifPlayback(mode === "gif" ? frames.length : 1, TEMPO_OPTIONS[tempoIndex].delay);
  const shownFrame = mode === "gif" ? frames[gifPlayback.currentIndex] ?? selectedFrame : selectedFrame;
  const previewFrame = useMemo(() => toSavedFrame(shownFrame), [shownFrame]);
  const example = isMotionEffect(mode) && !text.trim() ? MOTION_PRESETS[mode].example : null;
  const displayFrame = useMemo(() => example ? { ...previewFrame, text: example } : previewFrame, [previewFrame, example]);
  const motionPreview = useMotionPreview(isMotionEffect(mode) ? mode : null, displayFrame, backgroundColor);
  const motionSrc = gifPlayback.isPlaying ? motionPreview?.url : motionPreview?.poster;
  const themePreviewFrames = useMemo(
    () => (mode === "gif" ? frames : [example ? { ...selectedFrame, text: example } : selectedFrame]),
    [frames, mode, selectedFrame, example],
  );
  const {
    suggest,
    status: autoStyleStatus,
    error: autoStyleError,
    reason: autoStyleReason,
    reset: resetAutoStyle,
  } = useAutoStyle();

  useEffect(() => {
    resetAutoStyle();
  }, [selectedFrameIndex, text, resetAutoStyle]);
  const logoRef = useRef<HTMLButtonElement>(null);
  const animIndexRef = useRef(0);
  const clickCountRef = useRef(0);
  const rapidClickCountRef = useRef(0);
  const lastClickTimeRef = useRef(0);
  const nextDropIdRef = useRef(0);
  const [emojiDrops, setEmojiDrops] = useState<EmojiDrop[]>([]);

  // いま作っている絵文字 + ダウンロード履歴から最大10種類。どちらも無ければサンプル
  const createRainSources = useCallback(async (): Promise<string[]> => {
    const current = toSavedEmoji(mode, frames, selectedFrame, TEMPO_OPTIONS[tempoIndex].delay, background);
    const currentKey = current ? emojiKey(current) : null;
    const history = shuffle(loadEmojiHistory().filter((saved) => emojiKey(saved) !== currentKey));
    const picked = (current ? [current, ...history] : history).slice(0, MAX_RAIN_KINDS);
    const emojis = picked.length > 0 ? picked : createSampleEmojis();
    // 一部の描画に失敗しても、描けたものだけで降らせる
    const results = await Promise.allSettled(emojis.map((emoji) => renderSavedEmoji(emoji, CANVAS_SIZE)));
    return results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
  }, [background, frames, mode, selectedFrame, tempoIndex]);

  const startEmojiRain = useCallback(async () => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const sources = await createRainSources();
    if (sources.length === 0) return;
    const newDrops = createEmojiDrops(nextDropIdRef.current, sources);
    nextDropIdRef.current += newDrops.length;
    setEmojiDrops((current) => [...current, ...newDrops].slice(-MAX_RAIN_DROPS));
  }, [createRainSources]);

  const handleEmojiDropEnd = useCallback((id: number) => {
    setEmojiDrops((current) => current.filter((drop) => drop.id !== id));
  }, []);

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

  const handleSurprise = useCallback(async () => {
    if (!text.trim()) return;
    const result = await suggest(text, creationMode === "motion");
    if (!result) return;
    if (result.motion) setMotion(result.motion);
    trackEvent("auto_style_used", {
      font_index: result.fontIndex, color_index: result.colorIndex,
      ...(result.motion && { motion_applied: true }),
    });
    setFrames((current) => current.map((frame, index) => (
      index === selectedFrameIndex
        ? {
            ...frame,
            textColor: COLOR_OPTIONS[result.colorIndex].value,
            fontIndex: result.fontIndex,
          }
        : frame
    )));
  }, [creationMode, selectedFrameIndex, text, suggest]);

  const handleModeChange = useCallback((nextMode: CreationMode) => {
    resetAutoStyle();
    if (nextMode === "motion" && creationMode !== "motion") trackEvent("motion_open", {});
    setCreationMode(nextMode);
    setSelectedFrameIndex(0);
    if (nextMode === "sequence") {
      setFrames((current) => current.length >= 2
        ? current
        : [...current, { ...current[0], text: "" }]
      );
    }
  }, [creationMode, resetAutoStyle]);

  const handleFrameTextChange = useCallback((index: number, nextText: string) => {
    setFrames((current) => current.map((frame, frameIndex) => (
      frameIndex === index ? { ...frame, text: nextText } : frame
    )));
  }, []);

  const handleTextChange = useCallback((nextText: string) => {
    handleFrameTextChange(selectedFrameIndex, nextText);
  }, [handleFrameTextChange, selectedFrameIndex]);

  const handleColorChange = useCallback((nextColor: string) => {
    if (autoStyleStatus === "loading") resetAutoStyle();
    setFrames((current) => current.map((frame, index) => (
      index === selectedFrameIndex ? { ...frame, textColor: nextColor } : frame
    )));
  }, [autoStyleStatus, resetAutoStyle, selectedFrameIndex]);

  const handleBackgroundChange = useCallback((nextBackground: BackgroundMode) => {
    setBackground(nextBackground);
    saveBackground(nextBackground);
  }, []);

  const handleFontSelect = useCallback((nextFontIndex: number) => {
    if (autoStyleStatus === "loading") resetAutoStyle();
    if (nextFontIndex === selectedFontIndex) return;
    trackEvent("font_changed", { font_index: nextFontIndex });
    setFrames((current) => current.map((frame, index) => (
      index === selectedFrameIndex ? { ...frame, fontIndex: nextFontIndex } : frame
    )));
  }, [autoStyleStatus, resetAutoStyle, selectedFontIndex, selectedFrameIndex]);

  const handleAddFrame = useCallback(() => {
    if (frames.length >= MAX_GIF_FRAMES) return;
    const previousFrame = frames[frames.length - 1] ?? DEFAULT_GIF_FRAME;
    setFrames([...frames, { ...previousFrame, text: "" }]);
    setSelectedFrameIndex(frames.length);
  }, [frames]);

  const handleDeleteFrame = useCallback((index: number) => {
    if (frames.length <= 2) return;
    if (autoStyleStatus === "loading") resetAutoStyle();
    const next = frames.filter((_, frameIndex) => frameIndex !== index);
    setFrames(next);
    if (selectedFrameIndex === index) {
      setSelectedFrameIndex(Math.min(index, next.length - 1));
    } else if (selectedFrameIndex > index) {
      setSelectedFrameIndex(selectedFrameIndex - 1);
    }
  }, [autoStyleStatus, resetAutoStyle, frames, selectedFrameIndex]);

  // コマ送りは1コマ目の文字から名前を作る
  const nameSource = mode === "gif" ? frames[0]?.text ?? "" : text;
  // 手で直した名前。元にしたテキストが変わったら捨てて、テキストから作り直す
  const [editedName, setEditedName] = useState<string | null>(null);
  const [editedNameSource, setEditedNameSource] = useState(nameSource);
  if (editedNameSource !== nameSource) {
    setEditedNameSource(nameSource);
    setEditedName(null);
  }
  const suggestedName = useEmojiName(nameSource);
  const nameValue = (editedNameSource === nameSource ? editedName : null) ?? suggestedName.name;
  const emojiName = emojiNameFromField(nameValue);
  const fileExtension = mode === "image" ? "png" : "gif";
  const fileName = safeFileName(emojiName ?? nameSource, fileExtension);

  const canDownload = mode === "gif"
    ? frames.length >= 2 && frames.every((frame) => Boolean(frame.text.trim()))
    : Boolean(text.trim());

  const handleDownload = useCallback(async () => {
    if (!canDownload || isDownloading) return false;
    setIsDownloading(true);
    setDownloadError(null);

    try {
      if (isMotionEffect(mode)) {
        const frame = toSavedFrame(selectedFrame);
        const blob = motionPreview?.blob ?? await renderAnimatedGif({
          motion: mode, frame, backgroundColor, size: CANVAS_SIZE,
        });
        downloadBlob(blob, fileName);
        trackEvent("download_motion_gif", { background, motion: mode });
        addEmojiToHistory({ kind: mode, frame, background });
        return true;
      }

      if (mode === "gif") {
        const blob = await renderAnimatedGif({
          frames: frames.map((frame) => ({
            text: frame.text,
            fontFamily: FONTS[frame.fontIndex].value,
            textColor: frame.textColor,
          })),
          frameDelay: TEMPO_OPTIONS[tempoIndex].delay,
          backgroundColor,
          size: CANVAS_SIZE,
        });
        downloadBlob(blob, fileName);
        trackEvent("download_gif", {
          background,
          frame_count: frames.length,
          frame_delay: TEMPO_OPTIONS[tempoIndex].delay,
        });
        addEmojiToHistory({
          kind: "gif",
          frames: frames.map(toSavedFrame),
          frameDelay: TEMPO_OPTIONS[tempoIndex].delay,
          background,
        });
        return true;
      }

      const displayFont = await loadRenderFont(FONTS[selectedFontIndex].value, CANVAS_SIZE, text);

      const canvas = document.createElement("canvas");
      canvas.width = CANVAS_SIZE;
      canvas.height = CANVAS_SIZE;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvasを初期化できませんでした");

      renderTextToCanvas(ctx, {
        lines: text.split("\n"),
        fontFamily: displayFont,
        textColor,
        backgroundColor,
        canvasWidth: CANVAS_SIZE,
        canvasHeight: CANVAS_SIZE,
      });

      const blob = await canvasToBlob(canvas);
      downloadBlob(blob, fileName);
      trackEvent("download_png", {
        background,
        color_index: COLOR_OPTIONS.findIndex((color) => color.value === textColor),
        font_index: selectedFontIndex,
      });
      addEmojiToHistory({ kind: "image", frame: toSavedFrame(selectedFrame), background });
      return true;
    } catch (err) {
      captureException(err, mode === "image" ? "download.png" : "download.gif");
      setDownloadError("ダウンロードできませんでした。もう一度試してね");
      console.error(err);
      return false;
    } finally {
      setIsDownloading(false);
    }
  }, [background, backgroundColor, motionPreview, canDownload, fileName, frames, isDownloading, mode, selectedFontIndex, selectedFrame, tempoIndex, text, textColor]);

  return (
    <div className="min-h-screen bg-white dark:bg-gray-950">
      <EmojiRain drops={emojiDrops} onDropEnd={handleEmojiDropEnd} />

      <SiteHeader logoRef={logoRef} onLogoClick={handleLogoClick} />

      {/* メインコンテンツ — 縦一直線 */}
      <main className="max-w-2xl lg:max-w-5xl mx-auto px-8 py-8 flex flex-col gap-12">

        {/* 広い画面では、左で操作して右で結果を見る */}
        <div className="flex flex-col gap-12 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-10">

        <div className="flex flex-col gap-12">
        <Section label="つくる">
          <ModeSwitcher mode={creationMode} onChange={handleModeChange} />

          {mode === "gif" && (
            // 初回の高さ計測中もコマの入力欄は残し、フォーカスと選択範囲を保つ。
            <div className={imageLayout ? "absolute" : "contents"}>
              <GifFrames
                frames={frames}
                selectedIndex={selectedFrameIndex}
                onSelect={setSelectedFrameIndex}
                onTextChange={handleFrameTextChange}
                onAdd={handleAddFrame}
                onDelete={handleDeleteFrame}
              />
              <GifControls
                isPlaying={gifPlayback.isPlaying}
                onTogglePlaying={gifPlayback.togglePlaying}
                tempoOptions={TEMPO_OPTIONS}
                tempoIndex={tempoIndex}
                onTempoChange={setTempoIndex}
                currentIndex={gifPlayback.currentIndex}
                frameCount={frames.length}
              />
            </div>
          )}

          <TextInput
            text={text}
            onTextChange={handleTextChange}
            onSurprise={() => void handleSurprise()}
            surpriseLoading={autoStyleStatus === "loading"}
            surpriseError={autoStyleError}
            surpriseReason={autoStyleReason}
            showTextInput={imageLayout || creationMode === "motion"}
          >
            {creationMode === "motion" && !imageLayout && (
              <MotionPicker
                frame={previewFrame}
                backgroundColor={backgroundColor}
                motion={motion}
                onChange={(nextMotion) => {
                  resetAutoStyle();
                  setMotion(nextMotion);
                }}
                playing={gifPlayback.isPlaying}
                onTogglePlaying={gifPlayback.togglePlaying}
              />
            )}
          </TextInput>
        </Section>

        <Section label="ととのえる">
          <ColorPanel
            textColor={textColor}
            background={background}
            colorOptions={COLOR_OPTIONS}
            onColorChange={handleColorChange}
            onBackgroundChange={handleBackgroundChange}
          />

          <PreviewGrid
            text={text}
            textColor={textColor}
            backgroundColor={backgroundColor}
            fonts={FONTS}
            selectedFontIndex={selectedFontIndex}
            onFontSelect={handleFontSelect}
          />
        </Section>
        </div>

        {/* 画像では右を左と同じ高さに伸ばし、ダウンロードボタンの下端を揃える。GIFは左が長いので右を追従させる */}
        <div
          ref={columnRef}
          className={imageLayout
            ? "lg:grid lg:grid-cols-1 lg:self-stretch"
            : "lg:grid lg:grid-cols-1 lg:min-h-(--image-column-height) lg:sticky lg:top-8"}
          style={imageColumnHeight === undefined
            ? undefined
            : { "--image-column-height": `${imageColumnHeight}px` } as React.CSSProperties}
        >
        <Section label="できあがり">
          <MainPreview
            frame={displayFrame}
            backgroundColor={backgroundColor}
            motion={isMotionEffect(mode) ? mode : undefined}
            playing={isMotionEffect(mode) && gifPlayback.isPlaying}
            label={example ? `動きの見本「${example}」` : undefined}
          />
          <ThemePreview
            motionSrc={motionSrc}
            motion={isMotionEffect(mode) ? mode : undefined}
            frames={themePreviewFrames}
            currentIndex={mode === "gif" ? gifPlayback.currentIndex : 0}
            backgroundColor={backgroundColor}
          />

          <div className="mt-auto flex flex-col gap-3">
            <EmojiNameField
              value={nameValue}
              onChange={setEditedName}
              fileName={emojiName && nameSource.trim() ? fileName : null}
              hasText={Boolean(nameSource.trim())}
              isLoading={suggestedName.isLoading}
            />
            <div className="relative flex flex-col items-center gap-1">
              <DownloadButton
                key={mode}
                mode={mode === "image" ? "image" : "gif"}
                textColor={textColor}
                canDownload={canDownload}
                isDownloading={isDownloading}
                onDownload={handleDownload}
              />
              {downloadError && (
                <p className="text-xs text-red-600 dark:text-red-400">{downloadError}</p>
              )}
            </div>
          </div>
        </Section>
        </div>

        </div>

        <SiteFooter />
      </main>
    </div>
  );
}

export default App;
