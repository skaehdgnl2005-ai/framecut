import React from 'react';
import { Camera, Loader2, Sparkles, X } from 'lucide-react';
import type { NeighborFrameItem } from '../../shared/types';
import { formatTimecode } from '../utils/time';

interface NeighborFramesProps {
  items: NeighborFrameItem[];
  loading: boolean;
  currentFrame: number;
  onSelectFrame: (frameNumber: number) => void;
  onQuickSaveFrame: (frameNumber: number, timestamp: number) => void;
  onClose: () => void;
}

export const NeighborFrames: React.FC<NeighborFramesProps> = ({
  items,
  loading,
  currentFrame,
  onSelectFrame,
  onQuickSaveFrame,
  onClose,
}) => {
  return (
    <div className="shrink-0 bg-[#10131a] border-t border-white/8 px-3 py-2">
      <div className="flex items-center justify-between mb-1.5">
        <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-300">
          <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
          주변 7프레임 정밀 비교
          <span className="text-slate-500 font-normal">
            (클릭하여 정확한 프레임으로 이동 · 호버 버튼으로 바로 저장)
          </span>
          {loading && <Loader2 className="w-3 h-3 text-sky-400 animate-spin" />}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-0.5 rounded hover:bg-white/10 text-slate-500 hover:text-slate-200 cursor-pointer"
          title="주변 프레임 비교 닫기 (F)"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-2">
        {items.length === 0 ? (
          Array.from({ length: 7 }).map((_, i) => (
            <div
              key={i}
              className="aspect-video rounded-lg bg-white/4 border border-white/6 animate-pulse"
            />
          ))
        ) : (
          items.map((item) => {
            const isCenter = item.frameNumber === currentFrame || item.offset === 0;
            const offsetLabel =
              item.offset === 0
                ? '현재'
                : item.offset > 0
                  ? `+${item.offset}f`
                  : `${item.offset}f`;
            return (
              <div
                key={item.frameNumber}
                onClick={() => onSelectFrame(item.frameNumber)}
                className={`group relative aspect-video rounded-lg overflow-hidden cursor-pointer border-2 transition-all bg-black ${
                  isCenter
                    ? 'border-sky-400 shadow-lg shadow-sky-500/20 scale-[1.01]'
                    : 'border-white/10 hover:border-slate-400/60 opacity-85 hover:opacity-100'
                }`}
              >
                <img
                  src={item.dataUrl}
                  alt={`Frame ${item.frameNumber}`}
                  className="w-full h-full object-contain"
                  draggable={false}
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/50 to-transparent px-1.5 py-1 flex items-center justify-between text-[10px] tabular-nums">
                  <span
                    className={`font-semibold ${
                      isCenter ? 'text-sky-300' : 'text-slate-300'
                    }`}
                  >
                    {offsetLabel}
                  </span>
                  <span className="text-slate-400">#{item.frameNumber}</span>
                </div>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onQuickSaveFrame(item.frameNumber, item.timestamp);
                  }}
                  title={`프레임 #${item.frameNumber} (${formatTimecode(item.timestamp, true)}) 바로 저장`}
                  className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 p-1 rounded-md bg-sky-500 hover:bg-sky-400 text-slate-950 shadow transition-opacity cursor-pointer"
                >
                  <Camera className="w-3 h-3" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
