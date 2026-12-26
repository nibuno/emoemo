import { useState, useReducer, useCallback, useEffect, useMemo } from "react";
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
import { toDownloadEmoji, toEmojiFrame } from "./editor/emoji";
import { trackEvent } from "./utils/analytics";
import { loadBackground, saveBackground } from "./utils/backgroundPreference";
import { safeFileName } from "./utils/fileName";
import { emojiNameFromField } from "./utils/emojiName";
import { MOTION_PRESETS, isMotionEffect } from "./utils/textMotions";
import { useEmojiRain } from "./hooks/useEmojiRain";
import { useLogoAnimation } from "./hooks/useLogoAnimation";
import { useDownload } from "./hooks/useDownload";
import { useMotionPreview } from "./hooks/useMotionPreview";
import { useEmojiName } from "./hooks/useEmojiName";
import { useAutoStyle } from "./hooks/useAutoStyle";
import { useGifPlayback } from "./hooks/useGifPlayback";
import { useImageColumnHeight } from "./hooks/useImageColumnHeight";
import { BACKGROUND_COLORS, COLOR_OPTIONS, FONTS, TEMPO_OPTIONS } from "./constants";
import type { BackgroundMode } from "./types";
import type { CreationMode } from "./types/emoji";

function App() {
  const [editor, dispatch] = useReducer(editorReducer, null, () => createEditorState(loadBackground()));
  const { mode: creationMode, motion, frames, selectedIndex: selectedFrameIndex, tempoIndex, background } = editor;
  const mode = creationMode === "sequence" ? "gif" : creationMode === "motion" ? motion : "image";
  const backgroundColor = BACKGROUND_COLORS[background];
  const selectedFrame = frames[selectedFrameIndex];
  const { text, textColor, fontIndex: selectedFontIndex } = selectedFrame;

  const { columnRef, imageColumnHeight, imageLayout } = useImageColumnHeight(creationMode === "text");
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
  const { handleDownload, isDownloading, downloadError } = useDownload({
    emoji: downloadEmoji,
    fileName,
    selectedFontIndex,
    motionPreviewBlob: motionPreview?.blob,
  });

  const { emojiDrops, startEmojiRain, handleEmojiDropEnd } = useEmojiRain(editor);
  const { logoRef, handleLogoClick } = useLogoAnimation(startEmojiRain);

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
