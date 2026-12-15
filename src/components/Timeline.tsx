import React, { useMemo, useRef, useState } from 'react';
import { ZoomIn, ZoomOut } from 'lucide-react';
import type {
  BookmarkFrame,
  TimelineThumbnail,
  TrimSegment,
} from '../../shared/types';
import { formatDurationShort, formatTimecode } from '../utils/time';

interface TimelineProps {
  duration: number;
  fps: number;
  currentTime: number;
  inTime: number;
  outTime: number;
  thumbnails: TimelineThumbnail[];
  bookmarks: BookmarkFrame[];
  segments: TrimSegment[];
  onSeek: (time: number) => void;
  onStepFrames: (delta: number) => void;
  onChangeIn: (time: number) => void;
  onChangeOut: (time: number) => void;
  onSelectBookmark: (bm: BookmarkFrame) => void;
}

type DragTarget = 'playhead' | 'in' | 'out' | null;

export const Timeline: React.FC<TimelineProps> = ({
  duration,
  fps,
  currentTime,
  inTime,
  outTime,
  thumbnails,
  bookmarks,
  segments,
  onSeek,
  onStepFrames,
  onChangeIn,
  onChangeOut,
  onSelectBookmark,
}) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  const [dragTarget, setDragTarget] = useState<DragTarget>(null);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [hoverPct, setHoverPct] = useState<number>(0);

  const safeDuration = Math.max(0.001, duration);

  const clientXToTime = (clientX: number): number => {
    const el = trackRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return ratio * safeDuration;
  };

  const handlePointerDown = (target: DragTarget, e: React.PointerEvent) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDragTarget(target);
    const t = clientXToTime(e.clientX);
    if (target === 'playhead') onSeek(t);
    else if (target === 'in') onChangeIn(Math.min(t, Math.max(0, outTime - 1 / fps)));
    else if (target === 'out') onChangeOut(Math.max(t, Math.min(safeDuration, inTime + 1 / fps)));
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const t = clientXToTime(e.clientX);
    setHoverTime(t);
    setHoverPct((t / safeDuration) * 100);

    if (!dragTarget) return;
    if (dragTarget === 'playhead') {
      onSeek(t);
    } else if (dragTarget === 'in') {
      const clamped = Math.max(0, Math.min(t, outTime - 1 / fps));
      onChangeIn(clamped);
      onSeek(clamped);
    } else if (dragTarget === 'out') {
      const clamped = Math.min(safeDuration, Math.max(t, inTime + 1 / fps));
      onChangeOut(clamped);
      onSeek(clamped);
    }
  };

  const handlePointerUp = () => {
    setDragTarget(null);
  };

  const handleWheel = (e: React.WheelEvent) => {
    if (e.ctrlKey) {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 1.25 : 0.8;
      setZoom((prev) => Math.max(1, Math.min(20, Number((prev * delta).toFixed(2)))));
    } else if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      // Allow horizontal trackpad scroll naturally
    } else {
      // Vertical wheel steps 1 frame (Shift = 10 frames)
      e.preventDefault();
      const step = e.shiftKey ? 10 : 1;
      onStepFrames(e.deltaY < 0 ? -step : step);
    }
  };

  const ticks = useMemo(() => {
    const desiredCount = Math.min(60, Math.max(6, Math.round(10 * zoom)));
    const rawStep = safeDuration / desiredCount;
    const niceSteps = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600];
    const step = niceSteps.find((s) => s >= rawStep) ?? Math.ceil(rawStep / 60) * 60;
    const list: number[] = [];
    for (let t = 0; t <= safeDuration; t += step) {
      list.push(t);
    }
    return list;
  }, [safeDuration, zoom]);

  const playheadPct = Math.max(0, Math.min(100, (currentTime / safeDuration) * 100));
  const inPct = Math.max(0, Math.min(100, (inTime / safeDuration) * 100));
  const outPct = Math.max(0, Math.min(100, (outTime / safeDuration) * 100));
  const selectedDuration = Math.max(0, outTime - inTime);

  return (
    <div
      className="shrink-0 bg-[#12151c] border-t border-white/8 px-3.5 pt-2 pb-3 select-none"
      onWheel={handleWheel}
    >
      {/* Timeline Header */}
      <div className="flex items-center justify-between gap-3 mb-2 text-[11px]">
        <div className="flex items-center gap-3 tabular-nums">
          <div className="flex items-center gap-1.5 text-amber-300 font-medium">
            <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30">
              In {formatTimecode(inTime, true)}
            </span>
            <span className="text-slate-500">→</span>
            <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30">
              Out {formatTimecode(outTime, true)}
            </span>
            <span className="text-slate-400 ml-1">
              (구간 길이: <strong className="text-slate-200">{formatDurationShort(selectedDuration)}</strong>)
            </span>
          </div>
          {hoverTime !== null && (
            <span className="hidden md:inline text-slate-500">
              커서: {formatTimecode(hoverTime, true)} (#{Math.round(hoverTime * fps)})
            </span>
          )}
        </div>

        {/* Zoom Slider */}
        <div className="flex items-center gap-1.5 text-slate-400">
          <span className="hidden lg:inline text-[10px] text-slate-500 mr-1">
            휠: 1프레임 이동 · Ctrl+휠: 확대
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(1, Number((z / 1.4).toFixed(2))))}
            className="p-1 rounded hover:bg-white/10 hover:text-white cursor-pointer"
            title="타임라인 축소"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <input
            type="range"
            min={1}
            max={20}
            step={0.5}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="w-20 accent-sky-400 cursor-pointer"
          />
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(20, Number((z * 1.4).toFixed(2))))}
            className="p-1 rounded hover:bg-white/10 hover:text-white cursor-pointer"
            title="타임라인 확대"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <span className="tabular-nums w-9 text-right text-slate-300">
            {zoom.toFixed(1)}x
          </span>
        </div>
      </div>

      {/* Scrollable Timeline Viewport */}
      <div
        ref={scrollRef}
        className="w-full overflow-x-auto pb-1"
      >
        <div
          ref={trackRef}
          style={{ width: `${zoom * 100}%`, minWidth: '100%' }}
          className="relative"
          onPointerDown={(e) => handlePointerDown('playhead', e)}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={() => {
            setHoverTime(null);
            if (!dragTarget) setDragTarget(null);
          }}
        >
          {/* Time Ruler */}
          <div className="relative h-5 border-b border-white/10 text-[10px] text-slate-500 tabular-nums">
            {ticks.map((t) => {
              const pct = (t / safeDuration) * 100;
              return (
                <div
                  key={t}
                  style={{ left: `${pct}%` }}
                  className="absolute top-0 bottom-0 flex flex-col justify-between"
                >
                  <span className="pl-1 leading-none whitespace-nowrap">
                    {formatTimecode(t, true).replace(/\.\d+$/, '')}
                  </span>
                  <div className="w-px h-1.5 bg-white/20" />
                </div>
              );
            })}
          </div>

          {/* Saved Multi-Clip Indicators Row */}
          {segments.length > 0 && (
            <div className="relative h-2.5 bg-[#0b0e14] border-b border-white/6">
              {segments.map((seg) => {
                const l = (seg.startTime / safeDuration) * 100;
                const w = Math.max(0.4, ((seg.endTime - seg.startTime) / safeDuration) * 100);
                return (
                  <div
                    key={seg.id}
                    style={{ left: `${l}%`, width: `${w}%` }}
                    title={`${seg.label}: ${formatTimecode(seg.startTime, true)} ~ ${formatTimecode(seg.endTime, true)}`}
                    className="absolute top-0.5 bottom-0.5 rounded-full bg-indigo-400/70 border border-indigo-300/60"
                  />
                );
              })}
            </div>
          )}

          {/* Main Filmstrip Track */}
          <div className="relative h-16 bg-[#0a0c10] rounded-b-lg overflow-hidden border border-t-0 border-white/10 cursor-crosshair">
            {/* Thumbnails */}
            <div className="absolute inset-0 flex">
              {thumbnails.length > 0 ? (
                thumbnails.map((thumb, idx) => (
                  <div key={idx} className="flex-1 h-full overflow-hidden border-r border-black/40 last:border-r-0">
                    <img
                      src={thumb.dataUrl}
                      alt=""
                      draggable={false}
                      className="w-full h-full object-cover opacity-80"
                    />
                  </div>
                ))
              ) : (
                <div className="w-full h-full flex items-center justify-center text-[11px] text-slate-600">
                  타임라인 썸네일 생성 중...
                </div>
              )}
            </div>

            {/* Dimmed outside selection regions */}
            <div
              style={{ width: `${inPct}%` }}
              className="absolute inset-y-0 left-0 bg-black/55 pointer-events-none"
            />
            <div
              style={{ left: `${outPct}%`, right: 0 }}
              className="absolute inset-y-0 bg-black/55 pointer-events-none"
            />

            {/* Selected In-Out Highlight Region */}
            <div
              style={{ left: `${inPct}%`, width: `${Math.max(0, outPct - inPct)}%` }}
              className="absolute inset-y-0 border-y-2 border-amber-400/90 bg-amber-400/12 pointer-events-none"
            />

            {/* Draggable In Handle */}
            <div
              style={{ left: `${inPct}%` }}
              onPointerDown={(e) => handlePointerDown('in', e)}
              title={`구간 시작점 (In): ${formatTimecode(inTime, true)} — 드래그하여 조절`}
              className="absolute inset-y-0 -translate-x-1/2 w-3.5 z-20 cursor-ew-resize group flex items-center justify-center"
            >
              <div className="w-1.5 h-full bg-amber-400 group-hover:bg-amber-300 rounded-l shadow-md flex items-center justify-center">
                <div className="w-0.5 h-5 bg-slate-950/70 rounded-full" />
              </div>
            </div>

            {/* Draggable Out Handle */}
            <div
              style={{ left: `${outPct}%` }}
              onPointerDown={(e) => handlePointerDown('out', e)}
              title={`구간 종료점 (Out): ${formatTimecode(outTime, true)} — 드래그하여 조절`}
              className="absolute inset-y-0 -translate-x-1/2 w-3.5 z-20 cursor-ew-resize group flex items-center justify-center"
            >
              <div className="w-1.5 h-full bg-amber-400 group-hover:bg-amber-300 rounded-r shadow-md flex items-center justify-center">
                <div className="w-0.5 h-5 bg-slate-950/70 rounded-full" />
              </div>
            </div>

            {/* Bookmark Pins */}
            {bookmarks.map((bm) => {
              const pct = (bm.timestamp / safeDuration) * 100;
              return (
                <button
                  key={bm.id}
                  type="button"
                  style={{ left: `${pct}%` }}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectBookmark(bm);
                  }}
                  title={`북마크 #${bm.frameNumber} (${formatTimecode(bm.timestamp, true)})`}
                  className="absolute top-0 bottom-0 -translate-x-1/2 z-20 w-3 flex flex-col items-center cursor-pointer group"
                >
                  <div className="w-2.5 h-2.5 rotate-45 -mt-1 bg-emerald-400 border border-slate-950 group-hover:scale-125 transition-transform" />
                  <div className="w-px flex-1 bg-emerald-400/70" />
                </button>
              );
            })}

            {/* Hover Ghost Cursor */}
            {hoverTime !== null && !dragTarget && (
              <div
                style={{ left: `${hoverPct}%` }}
                className="absolute inset-y-0 w-px bg-white/35 pointer-events-none z-10"
              />
            )}

            {/* Playhead Needle */}
            <div
              style={{ left: `${playheadPct}%` }}
              className="absolute inset-y-0 -translate-x-1/2 z-30 pointer-events-none flex flex-col items-center"
            >
              <div className="w-3 h-3 rounded-b-sm bg-sky-400 border border-slate-950 shadow-md" />
              <div className="w-0.5 flex-1 bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.8)]" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
