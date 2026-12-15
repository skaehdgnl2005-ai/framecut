import React, { useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  Camera,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Copy,
  Film,
  Maximize2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sparkles,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { VideoMetadata } from '../../shared/types';
import { formatTimecode, parseJumpInput } from '../utils/time';

interface VideoStageProps {
  video: VideoMetadata;
  mediaSrc: string;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  currentTime: number;
  currentFrame: number;
  isPlaying: boolean;
  playbackRate: number;
  muted: boolean;
  loopSelection: boolean;
  isBookmarked: boolean;
  showNeighbors: boolean;
  codecError: boolean;
  proxyBusy: boolean;
  extractBusy: boolean;
  onTogglePlay: () => void;
  onStepFrames: (delta: number) => void;
  onSeekToTime: (time: number) => void;
  onSeekToFrame: (frame: number) => void;
  onJumpToStart: () => void;
  onJumpToEnd: () => void;
  onSetPlaybackRate: (rate: number) => void;
  onToggleMute: () => void;
  onSetIn: () => void;
  onSetOut: () => void;
  onToggleLoop: () => void;
  onToggleBookmark: () => void;
  onToggleNeighbors: () => void;
  onExtractCurrentFrame: () => void;
  onCopyCurrentFrame: () => void;
  onVideoError: () => void;
  onVideoLoaded: () => void;
  onCreateProxy: () => void;
}

const SPEEDS = [0.25, 0.5, 1, 1.5, 2];

export const VideoStage: React.FC<VideoStageProps> = ({
  video,
  mediaSrc,
  videoRef,
  currentTime,
  currentFrame,
  isPlaying,
  playbackRate,
  muted,
  loopSelection,
  isBookmarked,
  showNeighbors,
  codecError,
  proxyBusy,
  extractBusy,
  onTogglePlay,
  onStepFrames,
  onSeekToTime,
  onSeekToFrame,
  onJumpToStart,
  onJumpToEnd,
  onSetPlaybackRate,
  onToggleMute,
  onSetIn,
  onSetOut,
  onToggleLoop,
  onToggleBookmark,
  onToggleNeighbors,
  onExtractCurrentFrame,
  onCopyCurrentFrame,
  onVideoError,
  onVideoLoaded,
  onCreateProxy,
}) => {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragOrigin, setDragOrigin] = useState({ x: 0, y: 0 });
  const [editingJump, setEditingJump] = useState(false);
  const [jumpValue, setJumpValue] = useState('');

  const resetZoom = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if (zoom <= 1) return;
    setDragging(true);
    setDragOrigin({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!dragging) return;
    setPan({ x: e.clientX - dragOrigin.x, y: e.clientY - dragOrigin.y });
  };

  const handleMouseUp = () => setDragging(false);

  const startJumpEdit = () => {
    setJumpValue(formatTimecode(currentTime));
    setEditingJump(true);
  };

  const commitJumpEdit = () => {
    setEditingJump(false);
    const parsed = parseJumpInput(jumpValue, video.fps, video.duration);
    if (parsed) {
      onSeekToFrame(parsed.frame);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 min-w-0 bg-[#090b0f]">
      {/* Video Canvas Area */}
      <div
        className={`flex-1 relative overflow-hidden studio-checker flex items-center justify-center min-h-0 ${
          zoom > 1 ? (dragging ? 'cursor-grabbing' : 'cursor-grab') : ''
        }`}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onDoubleClick={() => {
          if (zoom > 1) resetZoom();
          else onTogglePlay();
        }}
      >
        {codecError ? (
          <div className="max-w-md rounded-2xl bg-[#151923] border border-amber-500/30 p-6 text-center shadow-2xl">
            <div className="w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="w-6 h-6 text-amber-400" />
            </div>
            <h3 className="text-base font-semibold text-white mb-2">
              브라우저 기본 플레이어에서 재생할 수 없는 코덱입니다
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed mb-5">
              ({video.codec} · {video.ext}) 파일이지만 걱정하지 마세요!
              <br />
              프리뷰용 경량 MP4 프록시를 생성하면 매끄럽게 탐색할 수 있으며,
              <strong className="text-slate-200">
                {' '}
                실제 이미지 추출과 구간 자르기는 100% 원본 파일
              </strong>
              로 처리됩니다.
            </p>
            <button
              type="button"
              disabled={proxyBusy}
              onClick={onCreateProxy}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-semibold text-xs transition-colors cursor-pointer"
            >
              <Film className="w-4 h-4" />
              {proxyBusy ? '호환 프리뷰 생성 중...' : '호환 프리뷰 생성하기 (원본 유지)'}
            </button>
          </div>
        ) : (
          <video
            ref={videoRef}
            src={mediaSrc}
            preload="auto"
            playsInline
            muted={muted}
            onError={onVideoError}
            onLoadedMetadata={onVideoLoaded}
            onClick={() => {
              if (zoom <= 1) onTogglePlay();
            }}
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transition: dragging ? 'none' : 'transform 120ms ease-out',
            }}
            className="max-w-full max-h-full object-contain shadow-2xl select-none"
          />
        )}

        {/* Top-left Frame & Timecode HUD */}
        <div className="absolute top-3 left-3 flex items-center gap-2 pointer-events-none">
          <div className="px-2.5 py-1 rounded-lg bg-black/70 backdrop-blur-md border border-white/10 text-xs tabular-nums flex items-center gap-2">
            <span className="text-sky-400 font-bold">
              #{String(currentFrame).padStart(5, '0')}
            </span>
            <span className="text-slate-500">/</span>
            <span className="text-slate-400">{video.totalFrames - 1}</span>
            <span className="w-px h-3 bg-white/15" />
            <span className="text-slate-100 font-medium">
              {formatTimecode(currentTime)}
            </span>
          </div>
          {isBookmarked && (
            <div className="px-2 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[11px] font-medium flex items-center gap-1">
              <Bookmark className="w-3 h-3 fill-emerald-400" />
              북마크됨
            </div>
          )}
        </div>

        {/* Top-right Zoom Controls */}
        <div className="absolute top-3 right-3 flex items-center gap-1 bg-black/65 backdrop-blur-md border border-white/10 rounded-lg p-1">
          <button
            type="button"
            onClick={() => {
              const next = Math.max(1, Number((zoom - 0.5).toFixed(1)));
              setZoom(next);
              if (next === 1) setPan({ x: 0, y: 0 });
            }}
            className="p-1 rounded hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
            title="축소"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] tabular-nums text-slate-300 px-1 min-w-[38px] text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom(Math.min(4, Number((zoom + 0.5).toFixed(1))))}
            className="p-1 rounded hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
            title="확대 (세부 화질 확인)"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          {zoom > 1 && (
            <button
              type="button"
              onClick={resetZoom}
              className="p-1 rounded hover:bg-white/10 text-sky-400 cursor-pointer"
              title="원래 크기로 맞추기"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Transport & Quick Action Bar */}
      <div className="h-12 shrink-0 bg-[#12151c] border-t border-white/8 px-3 flex items-center justify-between gap-2 overflow-x-auto">
        {/* Left: Playback & Frame-Step Controls */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onJumpToStart}
            className="p-1.5 rounded-lg hover:bg-white/8 text-slate-400 hover:text-white transition-colors cursor-pointer"
            title="시작 지점으로 이동 (Home)"
          >
            <SkipBack className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onStepFrames(-10)}
            className="px-1.5 py-1 rounded-lg hover:bg-white/8 text-slate-400 hover:text-white text-[11px] font-medium flex items-center gap-0.5 transition-colors cursor-pointer"
            title="10프레임 뒤로 (Shift + ←)"
          >
            <ChevronsLeft className="w-3.5 h-3.5" />
            10f
          </button>
          <button
            type="button"
            onClick={() => onStepFrames(-1)}
            className="px-2 py-1 rounded-lg bg-white/6 hover:bg-sky-500/20 border border-white/8 hover:border-sky-400/40 text-slate-200 hover:text-sky-300 text-xs font-semibold flex items-center gap-0.5 transition-colors cursor-pointer"
            title="정확히 1프레임 뒤로 (←)"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            1f
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            className="w-9 h-8 mx-1 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 flex items-center justify-center shadow-md shadow-sky-500/20 transition-colors cursor-pointer"
            title="재생 / 일시정지 (Space)"
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => onStepFrames(1)}
            className="px-2 py-1 rounded-lg bg-white/6 hover:bg-sky-500/20 border border-white/8 hover:border-sky-400/40 text-slate-200 hover:text-sky-300 text-xs font-semibold flex items-center gap-0.5 transition-colors cursor-pointer"
            title="정확히 1프레임 앞으로 (→)"
          >
            1f
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onStepFrames(10)}
            className="px-1.5 py-1 rounded-lg hover:bg-white/8 text-slate-400 hover:text-white text-[11px] font-medium flex items-center gap-0.5 transition-colors cursor-pointer"
            title="10프레임 앞으로 (Shift + →)"
          >
            10f
            <ChevronsRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onJumpToEnd}
            className="p-1.5 rounded-lg hover:bg-white/8 text-slate-400 hover:text-white transition-colors cursor-pointer"
            title="끝 지점으로 이동 (End)"
          >
            <SkipForward className="w-4 h-4" />
          </button>

          <div className="w-px h-5 bg-white/10 mx-1.5" />

          {/* Direct Timecode / Frame Jump Input */}
          {editingJump ? (
            <input
              type="text"
              autoFocus
              value={jumpValue}
              onChange={(e) => setJumpValue(e.target.value)}
              onBlur={commitJumpEdit}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitJumpEdit();
                if (e.key === 'Escape') setEditingJump(false);
              }}
              placeholder="00:01:23.5 또는 #450"
              className="w-36 px-2 py-1 rounded-lg bg-[#090b0f] border border-sky-400 text-xs text-white tabular-nums outline-none"
            />
          ) : (
            <button
              type="button"
              onClick={startJumpEdit}
              className="px-2.5 py-1 rounded-lg bg-[#090b0f] hover:bg-white/8 border border-white/8 text-xs tabular-nums text-slate-200 transition-colors cursor-pointer"
              title="클릭하여 타임코드(00:01:20.5) 또는 프레임 번호(#450)로 직접 이동"
            >
              {formatTimecode(currentTime)}
              <span className="text-sky-400 ml-1.5">#{currentFrame}</span>
            </button>
          )}

          {/* Speed & Mute */}
          <select
            value={playbackRate}
            onChange={(e) => onSetPlaybackRate(Number(e.target.value))}
            className="ml-1 px-2 py-1 rounded-lg bg-[#090b0f] border border-white/8 text-xs text-slate-300 outline-none cursor-pointer"
            title="재생 속도"
          >
            {SPEEDS.map((s) => (
              <option key={s} value={s} className="bg-[#12151c]">
                {s}x
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onToggleMute}
            className="p-1.5 rounded-lg hover:bg-white/8 text-slate-400 hover:text-white transition-colors cursor-pointer"
            title={muted ? '음소거 해제' : '음소거'}
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>

        {/* Right: Quick Mark & Capture Actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleNeighbors}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
              showNeighbors
                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                : 'bg-white/5 border-white/8 text-slate-300 hover:bg-white/10'
            }`}
            title="현재 프레임 기준 -3 ~ +3 주변 프레임 비교 바 열기/닫기 (F)"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">주변 7프레임</span>
          </button>

          <div className="w-px h-5 bg-white/10 mx-0.5" />

          <button
            type="button"
            onClick={onSetIn}
            className="px-2.5 py-1.5 rounded-lg bg-amber-500/12 hover:bg-amber-500/22 border border-amber-500/30 text-amber-300 text-xs font-semibold transition-colors cursor-pointer"
            title="현재 위치를 구간 시작점(In)으로 설정 (I)"
          >
            [ 시작 I
          </button>
          <button
            type="button"
            onClick={onSetOut}
            className="px-2.5 py-1.5 rounded-lg bg-amber-500/12 hover:bg-amber-500/22 border border-amber-500/30 text-amber-300 text-xs font-semibold transition-colors cursor-pointer"
            title="현재 위치를 구간 종료점(Out)으로 설정 (O)"
          >
            끝 O ]
          </button>
          <button
            type="button"
            onClick={onToggleLoop}
            className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
              loopSelection
                ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                : 'bg-white/5 border-white/8 text-slate-400 hover:text-white'
            }`}
            title="선택 구간만 반복 재생 (L)"
          >
            <Repeat className="w-3.5 h-3.5" />
          </button>

          <div className="w-px h-5 bg-white/10 mx-0.5" />

          <button
            type="button"
            onClick={onToggleBookmark}
            className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
              isBookmarked
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                : 'bg-white/5 border-white/8 text-slate-300 hover:bg-white/10'
            }`}
            title="현재 프레임 북마크 추가/해제 (M)"
          >
            <Bookmark className={`w-3.5 h-3.5 ${isBookmarked ? 'fill-emerald-400' : ''}`} />
          </button>

          <button
            type="button"
            disabled={extractBusy}
            onClick={onCopyCurrentFrame}
            className="p-1.5 rounded-lg bg-white/6 hover:bg-white/12 border border-white/10 text-slate-200 disabled:opacity-50 transition-colors cursor-pointer"
            title="현재 프레임 원본 화질 클립보드 복사 (Ctrl+C)"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            disabled={extractBusy}
            onClick={onExtractCurrentFrame}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-semibold text-xs shadow-md shadow-sky-500/20 transition-colors cursor-pointer"
            title="현재 프레임 원본 화질 즉시 저장 (S)"
          >
            {extractBusy ? (
              <RotateCcw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Camera className="w-3.5 h-3.5" />
            )}
            프레임 저장
          </button>
        </div>
      </div>
    </div>
  );
};
