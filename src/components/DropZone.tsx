import React from 'react';
import {
  Camera,
  Clock,
  Film,
  FolderOpen,
  Layers,
  Scissors,
  Sparkles,
  Trash2,
} from 'lucide-react';

interface DropZoneProps {
  onOpenFile: () => void;
  onSelectPath: (filePath: string) => void;
  recentFiles: string[];
  onClearRecent: () => void;
  ffmpegMissing: boolean;
}

export const DropZone: React.FC<DropZoneProps> = ({
  onOpenFile,
  onSelectPath,
  recentFiles,
  onClearRecent,
  ffmpegMissing,
}) => {
  return (
    <div className="flex-1 flex flex-col items-center justify-center p-8 studio-checker relative overflow-auto">
      <div className="w-full max-w-2xl flex flex-col items-center gap-6">
        {ffmpegMissing && (
          <div className="w-full rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
            FFmpeg 또는 FFprobe가 시스템 PATH에서 감지되지 않았습니다. FFmpeg 설치 후 다시 실행해 주세요.
          </div>
        )}

        <div
          onClick={onOpenFile}
          className="w-full rounded-2xl border-2 border-dashed border-slate-700/80 hover:border-sky-400/70 bg-[#131720]/90 hover:bg-[#161c28] transition-all cursor-pointer p-12 flex flex-col items-center text-center shadow-2xl group"
        >
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-sky-500/20 to-indigo-500/20 border border-sky-400/30 flex items-center justify-center mb-5 group-hover:scale-105 transition-transform">
            <Film className="w-8 h-8 text-sky-400" />
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-white mb-2">
            동영상 파일을 여기에 끌어다 놓으세요
          </h1>
          <p className="text-sm text-slate-400 max-w-md mb-6 leading-relaxed">
            대용량 4K 영상도 업로드 대기 없이 즉시 열립니다.
            <br />
            MP4 · MOV · MKV · WebM · AVI 등 FFmpeg 지원 모든 포맷 호환
          </p>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenFile();
            }}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm shadow-lg shadow-sky-500/20 transition-colors cursor-pointer"
          >
            <FolderOpen className="w-4 h-4" />
            동영상 파일 선택
          </button>
        </div>

        <div className="w-full grid grid-cols-3 gap-3">
          <div className="rounded-xl bg-[#131720]/80 border border-white/8 p-4 flex flex-col gap-1.5">
            <div className="flex items-center gap-2 text-sky-400 text-xs font-semibold">
              <Camera className="w-4 h-4" />
              정확한 1프레임 추출
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              원본 해상도 그대로 PNG/JPG/WebP 저장 및 클립보드 즉시 복사
            </p>
          </div>
          <div className="rounded-xl bg-[#131720]/80 border border-white/8 p-4 flex flex-col gap-1.5">
            <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold">
              <Sparkles className="w-4 h-4" />
              주변 7프레임 비교
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              현재 시점 기준 -3 ~ +3 프레임을 나란히 보고 베스트 컷 선택
            </p>
          </div>
          <div className="rounded-xl bg-[#131720]/80 border border-white/8 p-4 flex flex-col gap-1.5">
            <div className="flex items-center gap-2 text-amber-400 text-xs font-semibold">
              <Scissors className="w-4 h-4" />
              무손실 &amp; 정밀 구간 컷
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              초고속 무손실 자르기, 프레임 정밀 컷, 다중 클립 일괄/병합 저장
            </p>
          </div>
        </div>

        {recentFiles.length > 0 && (
          <div className="w-full rounded-xl bg-[#131720]/80 border border-white/8 p-4">
            <div className="flex items-center justify-between mb-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-300">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                최근 열었던 동영상
              </div>
              <button
                type="button"
                onClick={onClearRecent}
                className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-300 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3 h-3" />
                기록 비우기
              </button>
            </div>
            <div className="flex flex-col gap-1">
              {recentFiles.map((fp) => {
                const name = fp.split(/[\\/]/).pop() ?? fp;
                return (
                  <button
                    key={fp}
                    type="button"
                    onClick={() => onSelectPath(fp)}
                    className="w-full text-left px-3 py-2 rounded-lg hover:bg-white/6 flex items-center justify-between gap-3 transition-colors group cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Layers className="w-3.5 h-3.5 text-sky-400/80 shrink-0" />
                      <span className="text-xs font-medium text-slate-200 truncate group-hover:text-white">
                        {name}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-500 truncate max-w-[50%]">
                      {fp}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
