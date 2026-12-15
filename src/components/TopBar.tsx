import React from 'react';
import {
  Clapperboard,
  ExternalLink,
  FolderCog,
  FolderOpen,
  Keyboard,
} from 'lucide-react';
import type { VideoMetadata } from '../../shared/types';
import { formatDurationShort, formatFileSize } from '../utils/time';

interface TopBarProps {
  video: VideoMetadata | null;
  outputDir: string;
  usingProxy: boolean;
  onOpenVideo: () => void;
  onChangeOutputDir: () => void;
  onOpenOutputDir: () => void;
  onOpenShortcuts: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  video,
  outputDir,
  usingProxy,
  onOpenVideo,
  onChangeOutputDir,
  onOpenOutputDir,
  onOpenShortcuts,
}) => {
  return (
    <header className="h-12 shrink-0 bg-[#12151c] border-b border-white/8 px-3.5 flex items-center justify-between gap-3">
      {/* Left: Brand & Open button */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex items-center gap-2 pr-2 border-r border-white/10 shrink-0">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-sky-500 to-indigo-500 flex items-center justify-center shadow-md shadow-sky-500/20">
            <Clapperboard className="w-4 h-4 text-white" />
          </div>
          <span className="text-sm font-bold tracking-tight text-white">
            Frame<span className="text-sky-400">Cut</span>
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenVideo}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/6 hover:bg-white/12 text-xs font-medium text-slate-200 transition-colors shrink-0 cursor-pointer"
        >
          <FolderOpen className="w-3.5 h-3.5 text-sky-400" />
          영상 열기
        </button>

        {video && (
          <div className="flex items-center gap-2 min-w-0 pl-1">
            <span
              className="text-xs font-semibold text-slate-100 truncate max-w-[240px]"
              title={video.filePath}
            >
              {video.fileName}
            </span>
            <div className="hidden lg:flex items-center gap-1.5 text-[11px] text-slate-400 tabular-nums shrink-0">
              <span className="px-1.5 py-0.5 rounded bg-white/5 border border-white/8 text-slate-300">
                {video.width}×{video.height}
              </span>
              <span className="px-1.5 py-0.5 rounded bg-sky-500/12 border border-sky-500/25 text-sky-300">
                {video.fpsLabel} fps
              </span>
              <span className="px-1.5 py-0.5 rounded bg-white/5 border border-white/8">
                {formatDurationShort(video.duration)}
              </span>
              <span className="px-1.5 py-0.5 rounded bg-white/5 border border-white/8">
                {video.codec}
              </span>
              <span className="px-1.5 py-0.5 rounded bg-white/5 border border-white/8">
                {formatFileSize(video.fileSize)}
              </span>
              {usingProxy && (
                <span
                  className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300"
                  title="프리뷰만 호환 프록시로 재생 중이며, 모든 추출 및 자르기는 원본 파일로 처리됩니다."
                >
                  프록시 프리뷰 (원본 출력)
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Right: Output Dir & Shortcuts */}
      <div className="flex items-center gap-2 shrink-0">
        {video && outputDir && (
          <div className="flex items-center gap-1 bg-[#0c0e13] border border-white/8 rounded-lg px-2 py-1 max-w-[290px]">
            <button
              type="button"
              onClick={onChangeOutputDir}
              className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 hover:text-white min-w-0 cursor-pointer"
              title={`저장 폴더 변경: ${outputDir}`}
            >
              <FolderCog className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate">{outputDir}</span>
            </button>
            <button
              type="button"
              onClick={onOpenOutputDir}
              className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-sky-300 transition-colors shrink-0 cursor-pointer"
              title="저장 폴더 탐색기에서 열기"
            >
              <ExternalLink className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={onOpenShortcuts}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/8 text-xs text-slate-300 hover:text-white transition-colors cursor-pointer"
          title="단축키 안내 (?)"
        >
          <Keyboard className="w-3.5 h-3.5 text-slate-400" />
          <span className="hidden sm:inline">단축키</span>
        </button>
      </div>
    </header>
  );
};
