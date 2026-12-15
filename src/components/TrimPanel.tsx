import React from 'react';
import {
  CheckCircle2,
  Combine,
  Film,
  Plus,
  RotateCcw,
  Scissors,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type { TrimMode, TrimSegment, VideoMetadata } from '../../shared/types';
import { formatDurationShort, formatTimecode, timeToFrame } from '../utils/time';

interface TrimPanelProps {
  video: VideoMetadata;
  inTime: number;
  outTime: number;
  trimMode: TrimMode;
  includeAudio: boolean;
  mergeClips: boolean;
  segments: TrimSegment[];
  busy: boolean;
  onChangeTrimMode: (mode: TrimMode) => void;
  onToggleIncludeAudio: () => void;
  onToggleMergeClips: () => void;
  onResetSelection: () => void;
  onAddSegment: () => void;
  onSelectSegment: (seg: TrimSegment) => void;
  onRemoveSegment: (id: string) => void;
  onClearSegments: () => void;
  onExportCurrentRange: () => void;
  onExportSegments: () => void;
}

export const TrimPanel: React.FC<TrimPanelProps> = ({
  video,
  inTime,
  outTime,
  trimMode,
  includeAudio,
  mergeClips,
  segments,
  busy,
  onChangeTrimMode,
  onToggleIncludeAudio,
  onToggleMergeClips,
  onResetSelection,
  onAddSegment,
  onSelectSegment,
  onRemoveSegment,
  onClearSegments,
  onExportCurrentRange,
  onExportSegments,
}) => {
  const inFrame = timeToFrame(inTime, video.fps, video.totalFrames);
  const outFrame = timeToFrame(outTime, video.fps, video.totalFrames);
  const rangeDuration = Math.max(0, outTime - inTime);
  const validRange = outTime - inTime >= 0.02;

  return (
    <div className="flex flex-col gap-4 p-3.5 overflow-y-auto flex-1 min-h-0">
      {/* Current In/Out Selection Card */}
      <section className="rounded-xl bg-[#0e1118] border border-white/8 p-3 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
            <Scissors className="w-3.5 h-3.5 text-amber-400" />
            현재 선택 구간
          </span>
          <button
            type="button"
            onClick={onResetSelection}
            className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
            title="선택 구간을 전체 영상으로 초기화"
          >
            <RotateCcw className="w-3 h-3" />
            초기화
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 tabular-nums">
          <div className="rounded-lg bg-[#090b0f] border border-amber-500/20 px-2.5 py-2">
            <div className="text-[10px] text-amber-400 font-semibold mb-0.5">시작점 (In · I)</div>
            <div className="text-xs font-bold text-slate-100">{formatTimecode(inTime, true)}</div>
            <div className="text-[10px] text-slate-500">프레임 #{inFrame}</div>
          </div>
          <div className="rounded-lg bg-[#090b0f] border border-amber-500/20 px-2.5 py-2">
            <div className="text-[10px] text-amber-400 font-semibold mb-0.5">종료점 (Out · O)</div>
            <div className="text-xs font-bold text-slate-100">{formatTimecode(outTime, true)}</div>
            <div className="text-[10px] text-slate-500">프레임 #{outFrame}</div>
          </div>
        </div>

        <div className="flex items-center justify-between text-[11px] px-1 tabular-nums">
          <span className="text-slate-400">선택 구간 길이</span>
          <span className="font-bold text-amber-300">
            {formatDurationShort(rangeDuration)} ({Math.max(0, outFrame - inFrame)}프레임)
          </span>
        </div>

        {/* Mode Selection */}
        <div className="flex flex-col gap-1.5 pt-1">
          <span className="text-[11px] font-semibold text-slate-400">자르기 방식 선택</span>

          <button
            type="button"
            onClick={() => onChangeTrimMode('accurate')}
            className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
              trimMode === 'accurate'
                ? 'bg-amber-500/12 border-amber-400/60'
                : 'bg-white/3 border-white/8 hover:bg-white/6'
            }`}
          >
            <div className="flex items-center justify-between mb-0.5">
              <span className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                정밀 프레임 컷 (추천)
              </span>
              {trimMode === 'accurate' && (
                <CheckCircle2 className="w-3.5 h-3.5 text-amber-400" />
              )}
            </div>
            <p className="text-[11px] text-slate-400 leading-snug">
              지정한 프레임 오차 0으로 깔끔하게 자르기 (고화질 MP4 출력)
            </p>
          </button>

          <button
            type="button"
            onClick={() => onChangeTrimMode('lossless')}
            className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
              trimMode === 'lossless'
                ? 'bg-sky-500/12 border-sky-400/60'
                : 'bg-white/3 border-white/8 hover:bg-white/6'
            }`}
          >
            <div className="flex items-center justify-between mb-0.5">
              <span className="text-xs font-bold text-slate-100 flex items-center gap-1.5">
                <Zap className="w-3.5 h-3.5 text-sky-400" />
                초고속 무손실 컷 (Stream Copy)
              </span>
              {trimMode === 'lossless' && (
                <CheckCircle2 className="w-3.5 h-3.5 text-sky-400" />
              )}
            </div>
            <p className="text-[11px] text-slate-400 leading-snug">
              재인코딩 없이 1~2초 완료, 원본 화질 100% 유지 (키프레임 경계 미세 오차 가능)
            </p>
          </button>
        </div>

        {/* Audio Option */}
        {video.hasAudio && (
          <button
            type="button"
            onClick={onToggleIncludeAudio}
            className="flex items-center justify-between px-2.5 py-2 rounded-lg bg-white/4 hover:bg-white/7 border border-white/8 text-xs transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2 text-slate-300">
              {includeAudio ? (
                <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-rose-400" />
              )}
              오디오 트랙 포함
            </span>
            <span
              className={`text-[11px] font-semibold ${
                includeAudio ? 'text-emerald-300' : 'text-rose-300'
              }`}
            >
              {includeAudio ? 'ON' : 'OFF (음소거)'}
            </span>
          </button>
        )}

        {/* Primary Export & Add-to-Queue buttons */}
        <div className="flex flex-col gap-2 pt-1">
          <button
            type="button"
            disabled={busy || !validRange}
            onClick={onExportCurrentRange}
            className="w-full py-2.5 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-amber-500/15 transition-colors cursor-pointer"
          >
            <Scissors className="w-4 h-4" />
            현재 선택 구간 바로 잘라내기
          </button>

          <button
            type="button"
            disabled={busy || !validRange}
            onClick={onAddSegment}
            className="w-full py-2 px-3 rounded-xl bg-white/6 hover:bg-white/12 border border-white/10 disabled:opacity-50 text-slate-200 font-medium text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-indigo-400" />
            다중 클립 목록에 구간 추가
          </button>
        </div>
      </section>

      {/* Multi-Clip Queue */}
      <section className="rounded-xl bg-[#0e1118] border border-white/8 p-3 flex flex-col gap-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
            <Film className="w-3.5 h-3.5 text-indigo-400" />
            다중 클립 목록
            <span className="px-1.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 text-[10px] tabular-nums">
              {segments.length}
            </span>
          </div>
          {segments.length > 0 && (
            <button
              type="button"
              onClick={onClearSegments}
              className="p-1 rounded hover:bg-white/10 text-slate-500 hover:text-rose-400 transition-colors cursor-pointer"
              title="클립 목록 비우기"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {segments.length === 0 ? (
          <div className="rounded-lg border border-dashed border-white/10 py-4 px-3 text-center text-[11px] text-slate-500 leading-relaxed">
            한 영상에서 여러 구간을 추출하거나 하나로 이어 붙이려면
            <br />
            구간을 선택한 뒤 <strong className="text-slate-300">목록에 추가</strong>를 눌러주세요.
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-1.5 max-h-52 overflow-y-auto pr-0.5">
              {segments.map((seg, idx) => (
                <div
                  key={seg.id}
                  onClick={() => onSelectSegment(seg)}
                  className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white/4 hover:bg-white/8 border border-white/6 cursor-pointer transition-colors group"
                >
                  <div className="min-w-0 tabular-nums">
                    <div className="text-xs font-semibold text-indigo-200 flex items-center gap-1.5">
                      <span>클립 {idx + 1}</span>
                      <span className="text-[10px] text-slate-400 font-normal">
                        ({formatDurationShort(seg.endTime - seg.startTime)})
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">
                      {formatTimecode(seg.startTime, true)} → {formatTimecode(seg.endTime, true)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveSegment(seg.id);
                    }}
                    className="p-1 rounded opacity-60 group-hover:opacity-100 hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 cursor-pointer"
                    title="클립 제거"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            {segments.length > 1 && (
              <button
                type="button"
                onClick={onToggleMergeClips}
                className={`flex items-center justify-between px-2.5 py-2 rounded-lg border text-xs transition-colors cursor-pointer ${
                  mergeClips
                    ? 'bg-indigo-500/15 border-indigo-400/50 text-indigo-200'
                    : 'bg-white/4 border-white/8 text-slate-300 hover:bg-white/7'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <Combine className="w-3.5 h-3.5" />
                  하나의 영상으로 이어 붙이기
                </span>
                <span className="text-[11px] font-semibold">
                  {mergeClips ? '병합 저장' : '개별 파일'}
                </span>
              </button>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={onExportSegments}
              className="w-full py-2 px-3 rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-50 text-white font-bold text-xs transition-colors cursor-pointer"
            >
              {mergeClips && segments.length > 1
                ? `${segments.length}개 클립 하나로 병합 내보내기`
                : `${segments.length}개 클립 일괄 내보내기`}
            </button>
          </>
        )}
      </section>
    </div>
  );
};
