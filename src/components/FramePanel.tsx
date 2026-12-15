import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  Camera,
  ChevronDown,
  ChevronRight,
  Copy,
  Images,
  Layers,
  Plus,
  Trash2,
} from 'lucide-react';
import type {
  BookmarkFrame,
  ImageFormat,
  VideoMetadata,
} from '../../shared/types';
import { formatTimecode } from '../utils/time';

interface FramePanelProps {
  video: VideoMetadata;
  currentFrame: number;
  currentTime: number;
  inTime: number;
  outTime: number;
  format: ImageFormat;
  quality: number;
  bookmarks: BookmarkFrame[];
  busy: boolean;
  onChangeFormat: (fmt: ImageFormat) => void;
  onChangeQuality: (q: number) => void;
  onExtractCurrent: () => void;
  onCopyCurrent: () => void;
  onToggleBookmark: () => void;
  onSelectBookmark: (bm: BookmarkFrame) => void;
  onRemoveBookmark: (id: string) => void;
  onClearBookmarks: () => void;
  onBatchExtractBookmarks: () => void;
  onIntervalExtract: (mode: 'seconds' | 'frames', step: number) => void;
}

const FORMATS: Array<{ id: ImageFormat; label: string; hint: string }> = [
  { id: 'png', label: 'PNG', hint: '무손실' },
  { id: 'jpg', label: 'JPG', hint: '고효율' },
  { id: 'webp', label: 'WebP', hint: '웹 최적' },
];

export const FramePanel: React.FC<FramePanelProps> = ({
  video,
  currentFrame,
  currentTime,
  inTime,
  outTime,
  format,
  quality,
  bookmarks,
  busy,
  onChangeFormat,
  onChangeQuality,
  onExtractCurrent,
  onCopyCurrent,
  onToggleBookmark,
  onSelectBookmark,
  onRemoveBookmark,
  onClearBookmarks,
  onBatchExtractBookmarks,
  onIntervalExtract,
}) => {
  const [intervalOpen, setIntervalOpen] = useState(false);
  const [intervalMode, setIntervalMode] = useState<'seconds' | 'frames'>('seconds');
  const [intervalStep, setIntervalStep] = useState<number>(1);

  const estimatedCount = useMemo(() => {
    const span = Math.max(0, outTime - inTime);
    const safeStep = Math.max(0.05, intervalStep || 1);
    if (intervalMode === 'seconds') {
      return Math.min(2000, Math.floor(span / safeStep) + 1);
    }
    const framesSpan = Math.round(span * video.fps);
    return Math.min(2000, Math.floor(framesSpan / Math.max(1, Math.round(safeStep))) + 1);
  }, [inTime, outTime, intervalMode, intervalStep, video.fps]);

  return (
    <div className="flex flex-col gap-4 p-3.5 overflow-y-auto flex-1 min-h-0">
      {/* Output Format */}
      <section className="rounded-xl bg-[#0e1118] border border-white/8 p-3 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-200">이미지 출력 설정</span>
          <span className="text-[11px] text-slate-500 tabular-nums">
            원본 {video.width}×{video.height}
          </span>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {FORMATS.map((f) => {
            const active = format === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => onChangeFormat(f.id)}
                className={`py-2 px-2 rounded-lg border text-center transition-all cursor-pointer ${
                  active
                    ? 'bg-sky-500/15 border-sky-400/60 text-sky-300'
                    : 'bg-white/3 border-white/8 text-slate-400 hover:text-slate-200 hover:bg-white/6'
                }`}
              >
                <div className="text-xs font-bold">{f.label}</div>
                <div className="text-[10px] opacity-75">{f.hint}</div>
              </button>
            );
          })}
        </div>

        {format !== 'png' && (
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400">화질 (Quality)</span>
              <span className="text-sky-300 font-semibold tabular-nums">{quality}%</span>
            </div>
            <input
              type="range"
              min={50}
              max={100}
              step={1}
              value={quality}
              onChange={(e) => onChangeQuality(Number(e.target.value))}
              className="w-full accent-sky-400 cursor-pointer"
            />
          </div>
        )}

        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={onExtractCurrent}
            className="w-full py-2.5 px-3 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-sky-500/15 transition-colors cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            현재 프레임 저장 (#{currentFrame}) · S
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onCopyCurrent}
            className="w-full py-2 px-3 rounded-xl bg-white/6 hover:bg-white/12 border border-white/10 disabled:opacity-50 text-slate-200 font-medium text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5 text-sky-400" />
            클립보드에 이미지 복사 · Ctrl+C
          </button>
        </div>
      </section>

      {/* Bookmarked Frames */}
      <section className="rounded-xl bg-[#0e1118] border border-white/8 p-3 flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
            <Bookmark className="w-3.5 h-3.5 text-emerald-400" />
            북마크 프레임
            <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 text-[10px] tabular-nums">
              {bookmarks.length}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onToggleBookmark}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 text-[11px] font-medium transition-colors cursor-pointer"
              title="현재 프레임 북마크 추가/제거 (M)"
            >
              <Plus className="w-3 h-3" />
              추가 (M)
            </button>
            {bookmarks.length > 0 && (
              <button
                type="button"
                onClick={onClearBookmarks}
                className="p-1 rounded hover:bg-white/10 text-slate-500 hover:text-rose-400 transition-colors cursor-pointer"
                title="북마크 모두 삭제"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {bookmarks.length === 0 ? (
          <div className="rounded-lg border border-dashed border-white/10 py-5 px-3 text-center text-[11px] text-slate-500 leading-relaxed">
            마음에 드는 장면에서 <kbd className="px-1.5 py-0.5 rounded bg-white/8 text-slate-300">M</kbd> 키를 눌러
            <br />
            여러 프레임을 모아 한 번에 저장하세요.
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-1.5 max-h-56 overflow-y-auto pr-0.5">
              {bookmarks.map((bm) => (
                <div
                  key={bm.id}
                  onClick={() => onSelectBookmark(bm)}
                  className={`flex items-center gap-2.5 p-1.5 rounded-lg border cursor-pointer transition-colors group ${
                    bm.frameNumber === currentFrame
                      ? 'bg-emerald-500/10 border-emerald-400/40'
                      : 'bg-white/3 border-white/6 hover:bg-white/7'
                  }`}
                >
                  <div className="w-16 h-9 rounded overflow-hidden bg-black shrink-0 border border-white/10">
                    {bm.thumbDataUrl ? (
                      <img
                        src={bm.thumbDataUrl}
                        alt=""
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full bg-white/5" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0 tabular-nums">
                    <div className="text-xs font-semibold text-slate-200">
                      #{String(bm.frameNumber).padStart(5, '0')}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {formatTimecode(bm.timestamp, true)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveBookmark(bm.id);
                    }}
                    className="p-1.5 rounded opacity-60 group-hover:opacity-100 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 transition-all cursor-pointer"
                    title="북마크 삭제"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={onBatchExtractBookmarks}
              className="w-full py-2 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Images className="w-3.5 h-3.5" />
              북마크 {bookmarks.length}장 일괄 추출
            </button>
          </>
        )}
      </section>

      {/* Interval Extraction (Collapsible) */}
      <section className="rounded-xl bg-[#0e1118] border border-white/8 overflow-hidden">
        <button
          type="button"
          onClick={() => setIntervalOpen((o) => !o)}
          className="w-full px-3 py-2.5 flex items-center justify-between text-xs font-semibold text-slate-300 hover:bg-white/4 transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-indigo-400" />
            선택 구간 등간격 연속 추출
          </span>
          {intervalOpen ? (
            <ChevronDown className="w-4 h-4 text-slate-500" />
          ) : (
            <ChevronRight className="w-4 h-4 text-slate-500" />
          )}
        </button>

        {intervalOpen && (
          <div className="px-3 pb-3 pt-1 border-t border-white/6 flex flex-col gap-2.5">
            <div className="text-[11px] text-slate-400 tabular-nums">
              대상 구간: <span className="text-amber-300">{formatTimecode(inTime, true)}</span> ~{' '}
              <span className="text-amber-300">{formatTimecode(outTime, true)}</span>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setIntervalMode('seconds');
                  setIntervalStep(1);
                }}
                className={`py-1.5 rounded-lg text-[11px] font-medium border cursor-pointer ${
                  intervalMode === 'seconds'
                    ? 'bg-indigo-500/20 border-indigo-400/50 text-indigo-200'
                    : 'bg-white/4 border-white/8 text-slate-400'
                }`}
              >
                초(sec) 간격
              </button>
              <button
                type="button"
                onClick={() => {
                  setIntervalMode('frames');
                  setIntervalStep(Math.max(1, Math.round(video.fps / 2)));
                }}
                className={`py-1.5 rounded-lg text-[11px] font-medium border cursor-pointer ${
                  intervalMode === 'frames'
                    ? 'bg-indigo-500/20 border-indigo-400/50 text-indigo-200'
                    : 'bg-white/4 border-white/8 text-slate-400'
                }`}
              >
                프레임 간격
              </button>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="number"
                min={intervalMode === 'seconds' ? 0.1 : 1}
                step={intervalMode === 'seconds' ? 0.5 : 1}
                value={intervalStep}
                onChange={(e) => setIntervalStep(Math.max(0.05, Number(e.target.value)))}
                className="w-24 px-2.5 py-1.5 rounded-lg bg-[#090b0f] border border-white/10 text-xs text-white tabular-nums outline-none focus:border-indigo-400"
              />
              <span className="text-xs text-slate-400">
                {intervalMode === 'seconds' ? '초마다 1장' : '프레임마다 1장'}
              </span>
              <span className="ml-auto text-[11px] font-semibold text-indigo-300 tabular-nums">
                약 {estimatedCount}장
              </span>
            </div>

            <button
              type="button"
              disabled={busy || outTime <= inTime}
              onClick={() => onIntervalExtract(intervalMode, intervalStep)}
              className="w-full py-2 px-3 rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-50 text-white font-semibold text-xs transition-colors cursor-pointer"
            >
              등간격 추출 시작 ({estimatedCount}장)
            </button>
          </div>
        )}
      </section>

      <div className="text-[11px] text-slate-500 px-1 tabular-nums">
        현재 위치: {formatTimecode(currentTime)} · #{currentFrame}
      </div>
    </div>
  );
};
