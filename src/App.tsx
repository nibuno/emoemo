import { useState, useReducer, useCallback, useEffect, useMemo, useRef } from "react";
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
import GifControls from "./components/GifControls";
import ModeSwitcher from "./components/ModeSwitcher";
import DownloadButton from "./components/DownloadButton";
import EmojiNameField from "./components/EmojiNameField";
import EmojiRain from "./components/EmojiRain";
import { createEditorState, editorReducer } from "./editor/editorReducer";
import { toDownloadEmoji, toEmojiFrame, toRainEmoji } from "./editor/emoji";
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
import { MOTION_PRESETS, isMotionEffect } from "./utils/textMotions";
import { useEmojiName } from "./hooks/useEmojiName";
import { useAutoStyle } from "./hooks/useAutoStyle";
import { useGifPlayback } from "./hooks/useGifPlayback";
import { useImageColumnHeight } from "./hooks/useImageColumnHeight";
import { BACKGROUND_COLORS, CANVAS_SIZE, COLOR_OPTIONS, FONTS, TEMPO_OPTIONS } from "./constants";
import type { BackgroundMode } from "./types";
import type { CreationMode, SavedEmoji } from "./types/emoji";
import type { EmojiDrop } from "./types/emojiRain";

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
  const [editor, dispatch] = useReducer(editorReducer, null, () => createEditorState(loadBackground()));
  const { mode: creationMode, motion, frames, selectedIndex: selectedFrameIndex, tempoIndex, background } = editor;
  const mode = creationMode === "sequence" ? "gif" : creationMode === "motion" ? motion : "image";
  const { columnRef, imageColumnHeight, imageLayout } = useImageColumnHeight(creationMode === "text");
  const backgroundColor = BACKGROUND_COLORS[background];
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const selectedFrame = frames[selectedFrameIndex];
  const { text, textColor, fontIndex: selectedFontIndex } = selectedFrame;
  const gifPlayback = useGifPlayback(mode === "gif" ? frames.length : 1, TEMPO_OPTIONS[tempoIndex].delay);
  const shownFrame = mode === "gif" ? frames[gifPlayback.currentIndex] ?? selectedFrame : selectedFrame;
  const previewFrame = useMemo(() => toEmojiFrame(shownFrame), [shownFrame]);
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
    error: autoStyleError,
    reason: autoStyleReason,
    clearMessage: clearAutoStyleMessage,
  } = useAutoStyle(editor.pendingSuggestion, dispatch);

  useEffect(() => {
    clearAutoStyleMessage();
  }, [selectedFrameIndex, text, clearAutoStyleMessage]);
  const logoRef = useRef<HTMLButtonElement>(null);
  const animIndexRef = useRef(0);
  const clickCountRef = useRef(0);
  const rapidClickCountRef = useRef(0);
  const lastClickTimeRef = useRef(0);
  const nextDropIdRef = useRef(0);
  const [emojiDrops, setEmojiDrops] = useState<EmojiDrop[]>([]);

  // いま作っている絵文字 + ダウンロード履歴から最大10種類。どちらも無ければサンプル
  const createRainSources = useCallback(async (): Promise<string[]> => {
    const current = toRainEmoji(editor);
    const currentKey = current ? emojiKey(current) : null;
    const history = shuffle(loadEmojiHistory().filter((saved) => emojiKey(saved) !== currentKey));
    const picked = (current ? [current, ...history] : history).slice(0, MAX_RAIN_KINDS);
    const emojis = picked.length > 0 ? picked : createSampleEmojis();
    // 一部の描画に失敗しても、描けたものだけで降らせる
    const results = await Promise.allSettled(emojis.map((emoji) => renderSavedEmoji(emoji, CANVAS_SIZE)));
    return results.flatMap((result) => (result.status === "fulfilled" ? [result.value] : []));
  }, [editor]);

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
    trackEvent("auto_style_used", {
      font_index: result.fontIndex, color_index: result.colorIndex,
      ...(result.motion && { motion_applied: true }),
    });
  }, [creationMode, text, suggest]);

  const handleModeChange = useCallback((nextMode: CreationMode) => {
    clearAutoStyleMessage();
    if (nextMode === "motion" && creationMode !== "motion") trackEvent("motion_open", {});
    dispatch({ type: "changeMode", mode: nextMode });
  }, [creationMode, clearAutoStyleMessage]);

  const handleFrameTextChange = useCallback((index: number, nextText: string) => {
    dispatch({ type: "changeText", index, text: nextText });
  }, []);

  const handleTextChange = useCallback((nextText: string) => {
    handleFrameTextChange(selectedFrameIndex, nextText);
  }, [handleFrameTextChange, selectedFrameIndex]);

  const handleColorChange = useCallback((nextColor: string) => {
    dispatch({ type: "changeColor", textColor: nextColor });
  }, []);

  const handleBackgroundChange = useCallback((nextBackground: BackgroundMode) => {
    dispatch({ type: "changeBackground", background: nextBackground });
    saveBackground(nextBackground);
  }, []);

  const handleFontSelect = useCallback((nextFontIndex: number) => {
    dispatch({ type: "changeFont", fontIndex: nextFontIndex });
    if (nextFontIndex !== selectedFontIndex) trackEvent("font_changed", { font_index: nextFontIndex });
  }, [selectedFontIndex]);

  const handleAddFrame = useCallback(() => {
    dispatch({ type: "addFrame" });
  }, []);

  const handleDeleteFrame = useCallback((index: number) => {
    dispatch({ type: "deleteFrame", index });
  }, []);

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

  const downloadEmoji = useMemo(() => toDownloadEmoji(editor), [editor]);

  const handleDownload = useCallback(async () => {
    if (!downloadEmoji || isDownloading) return false;
    setIsDownloading(true);
    setDownloadError(null);

    try {
      if (downloadEmoji.kind === "gif") {
        const { frames, frameDelay } = downloadEmoji;
        const blob = await renderAnimatedGif({
          frames,
          frameDelay,
          backgroundColor,
          size: CANVAS_SIZE,
        });
        downloadBlob(blob, fileName);
        trackEvent("download_gif", {
          background,
          frame_count: frames.length,
          frame_delay: frameDelay,
        });
        addEmojiToHistory(downloadEmoji);
        return true;
      }

      if (isMotionEffect(downloadEmoji.kind)) {
        const blob = motionPreview?.blob ?? await renderAnimatedGif({
          motion: downloadEmoji.kind, frame: downloadEmoji.frame, backgroundColor, size: CANVAS_SIZE,
        });
        downloadBlob(blob, fileName);
        trackEvent("download_motion_gif", { background, motion: downloadEmoji.kind });
        addEmojiToHistory(downloadEmoji);
        return true;
      }

      const { text, fontFamily, textColor } = downloadEmoji.frame;
      const displayFont = await loadRenderFont(fontFamily, CANVAS_SIZE, text);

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
      addEmojiToHistory(downloadEmoji);
      return true;
    } catch (err) {
      captureException(err, downloadEmoji.kind === "image" ? "download.png" : "download.gif");
      setDownloadError("ダウンロードできませんでした。もう一度試してね");
      console.error(err);
      return false;
    } finally {
      setIsDownloading(false);
    }
  }, [background, backgroundColor, motionPreview, downloadEmoji, fileName, isDownloading, selectedFontIndex]);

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
                onSelect={(index) => dispatch({ type: "selectFrame", index })}
                onTextChange={handleFrameTextChange}
                onAdd={handleAddFrame}
                onDelete={handleDeleteFrame}
              />
              <GifControls
                isPlaying={gifPlayback.isPlaying}
                onTogglePlaying={gifPlayback.togglePlaying}
                tempoOptions={TEMPO_OPTIONS}
                tempoIndex={tempoIndex}
                onTempoChange={(tempoIndex) => dispatch({ type: "changeTempo", tempoIndex })}
                currentIndex={gifPlayback.currentIndex}
                frameCount={frames.length}
              />
            </div>
          )}

          <TextInput
            text={text}
            onTextChange={handleTextChange}
            onSurprise={() => void handleSurprise()}
            surpriseLoading={editor.pendingSuggestion !== null}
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
                  clearAutoStyleMessage();
                  dispatch({ type: "changeMotion", motion: nextMotion });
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
                canDownload={downloadEmoji !== null}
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
