import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ExternalLink,
  Film,
  Loader2,
  Scissors,
  X,
  XCircle,
} from 'lucide-react';
import type {
  BookmarkFrame,
  ImageFormat,
  JobProgressEvent,
  NeighborFrameItem,
  TimelineThumbnail,
  TrimMode,
  TrimSegment,
  VideoMetadata,
} from '../shared/types';
import { DropZone } from './components/DropZone';
import { FramePanel } from './components/FramePanel';
import { NeighborFrames } from './components/NeighborFrames';
import { ShortcutsModal } from './components/ShortcutsModal';
import { Timeline } from './components/Timeline';
import { TopBar } from './components/TopBar';
import { TrimPanel } from './components/TrimPanel';
import { VideoStage } from './components/VideoStage';
import { formatTimecode, frameToTime, timeToFrame } from './utils/time';

const RECENT_STORAGE_KEY = 'framecut_recent_files_v1';

interface ToastItem {
  id: string;
  kind: 'success' | 'error' | 'info';
  title: string;
  subtitle?: string;
  openPath?: string;
  showFile?: string;
}

function loadRecentFiles(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 8) : [];
  } catch {
    return [];
  }
}

export function App() {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [ffmpegMissing, setFfmpegMissing] = useState(false);
  const [recentFiles, setRecentFiles] = useState<string[]>(() => loadRecentFiles());
  const [isDragOver, setIsDragOver] = useState(false);

  const [video, setVideo] = useState<VideoMetadata | null>(null);
  const [proxyPath, setProxyPath] = useState<string | null>(null);
  const [codecError, setCodecError] = useState(false);
  const [outputDir, setOutputDir] = useState<string>('');

  const [currentTime, setCurrentTime] = useState(0);
  const [currentFrame, setCurrentFrame] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [muted, setMuted] = useState(false);

  const [inTime, setInTime] = useState(0);
  const [outTime, setOutTime] = useState(0);
  const [loopSelection, setLoopSelection] = useState(false);

  const [activeTab, setActiveTab] = useState<'frame' | 'trim'>('frame');
  const [imageFormat, setImageFormat] = useState<ImageFormat>('png');
  const [imageQuality, setImageQuality] = useState(95);
  const [trimMode, setTrimMode] = useState<TrimMode>('accurate');
  const [includeAudio, setIncludeAudio] = useState(true);
  const [mergeClips, setMergeClips] = useState(false);

  const [thumbnails, setThumbnails] = useState<TimelineThumbnail[]>([]);
  const [showNeighbors, setShowNeighbors] = useState(true);
  const [neighborItems, setNeighborItems] = useState<NeighborFrameItem[]>([]);
  const [neighborLoading, setNeighborLoading] = useState(false);

  const [bookmarks, setBookmarks] = useState<BookmarkFrame[]>([]);
  const [segments, setSegments] = useState<TrimSegment[]>([]);

  const [extractBusy, setExtractBusy] = useState(false);
  const [activeJob, setActiveJob] = useState<JobProgressEvent | null>(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback((toast: Omit<ToastItem, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  // Check ffmpeg availability & subscribe to job progress
  useEffect(() => {
    window.framecut.checkFfmpeg().then((res) => {
      setFfmpegMissing(!res.ffmpeg || !res.ffprobe);
    });
    const unsubscribe = window.framecut.onJobProgress((ev) => {
      setActiveJob(ev);
    });
    return unsubscribe;
  }, []);

  const addRecentFile = useCallback((filePath: string) => {
    setRecentFiles((prev) => {
      const next = [filePath, ...prev.filter((p) => p !== filePath)].slice(0, 8);
      try {
        localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const loadVideoFile = useCallback(
    async (filePath: string) => {
      try {
        const meta = await window.framecut.probeVideo(filePath);
        setVideo(meta);
        setProxyPath(null);
        setCodecError(false);
        setOutputDir(meta.defaultOutputDir);
        setCurrentTime(0);
        setCurrentFrame(0);
        setIsPlaying(false);
        setInTime(0);
        setOutTime(meta.duration);
        setLoopSelection(false);
        setThumbnails([]);
        setNeighborItems([]);
        setBookmarks([]);
        setSegments([]);
        addRecentFile(filePath);

        // Generate filmstrip asynchronously
        window.framecut
          .generateFilmstrip(meta.filePath, meta.duration, 22)
          .then((thumbs) => setThumbnails(thumbs))
          .catch(() => {
            // non-critical
          });
      } catch (err) {
        pushToast({
          kind: 'error',
          title: '동영상을 열 수 없습니다',
          subtitle: err instanceof Error ? err.message : String(err),
        });
      }
    },
    [addRecentFile, pushToast]
  );

  const handleOpenVideoDialog = useCallback(async () => {
    const picked = await window.framecut.openVideoDialog();
    if (picked) {
      await loadVideoFile(picked);
    }
  }, [loadVideoFile]);

  const mediaSrc = useMemo(() => {
    if (!video) return '';
    return window.framecut.getMediaUrl(proxyPath ?? video.filePath);
  }, [video, proxyPath]);

  // Frame-accurate seeking helpers
  const seekToFrame = useCallback(
    (frame: number) => {
      if (!video) return;
      const clampedFrame = Math.max(0, Math.min(video.totalFrames - 1, Math.round(frame)));
      const targetTime = frameToTime(clampedFrame, video.fps, video.duration);
      setCurrentFrame(clampedFrame);
      setCurrentTime(targetTime);
      const el = videoRef.current;
      if (el && Number.isFinite(el.duration)) {
        el.currentTime = Math.min(el.duration, targetTime + 0.0005);
      }
    },
    [video]
  );

  const seekToTime = useCallback(
    (time: number) => {
      if (!video) return;
      const clamped = Math.max(0, Math.min(video.duration, time));
      const f = timeToFrame(clamped, video.fps, video.totalFrames);
      setCurrentTime(clamped);
      setCurrentFrame(f);
      const el = videoRef.current;
      if (el && Number.isFinite(el.duration)) {
        el.currentTime = Math.min(el.duration, clamped);
      }
    },
    [video]
  );

  const stepFrames = useCallback(
    (delta: number) => {
      if (!video) return;
      const el = videoRef.current;
      if (el && !el.paused) {
        el.pause();
        setIsPlaying(false);
      }
      seekToFrame(currentFrame + delta);
    },
    [video, currentFrame, seekToFrame]
  );

  const togglePlay = useCallback(() => {
    const el = videoRef.current;
    if (!el || !video || codecError) return;
    if (el.paused) {
      if (loopSelection && (el.currentTime < inTime || el.currentTime >= outTime - 0.02)) {
        el.currentTime = inTime;
      } else if (el.currentTime >= video.duration - 0.02) {
        el.currentTime = 0;
      }
      el.playbackRate = playbackRate;
      el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, [video, codecError, loopSelection, inTime, outTime, playbackRate]);

  // Keep playback state & exact video frame synced
  useEffect(() => {
    const el = videoRef.current;
    if (!el || !video) return;

    const onPlay = () => setIsPlaying(true);
    const onPause = () => {
      setIsPlaying(false);
      const t = el.currentTime;
      setCurrentTime(t);
      setCurrentFrame(timeToFrame(t, video.fps, video.totalFrames));
    };
    const onEnded = () => setIsPlaying(false);

    el.addEventListener('play', onPlay);
    el.addEventListener('pause', onPause);
    el.addEventListener('ended', onEnded);

    let rvfcId: number | null = null;
    let rafId: number | null = null;
    const anyVideo = el as HTMLVideoElement & {
      requestVideoFrameCallback?: (cb: () => void) => number;
      cancelVideoFrameCallback?: (id: number) => void;
    };

    const syncFrame = () => {
      if (!el.paused) {
        const t = el.currentTime;
        if (loopSelection && outTime > inTime + 0.05 && t >= outTime) {
          el.currentTime = inTime;
          setCurrentTime(inTime);
          setCurrentFrame(timeToFrame(inTime, video.fps, video.totalFrames));
        } else {
          setCurrentTime(t);
          setCurrentFrame(timeToFrame(t, video.fps, video.totalFrames));
        }
      }
      if (anyVideo.requestVideoFrameCallback) {
        rvfcId = anyVideo.requestVideoFrameCallback(syncFrame);
      } else {
        rafId = requestAnimationFrame(syncFrame);
      }
    };

    if (anyVideo.requestVideoFrameCallback) {
      rvfcId = anyVideo.requestVideoFrameCallback(syncFrame);
    } else {
      rafId = requestAnimationFrame(syncFrame);
    }

    return () => {
      el.removeEventListener('play', onPlay);
      el.removeEventListener('pause', onPause);
      el.removeEventListener('ended', onEnded);
      if (rvfcId !== null && anyVideo.cancelVideoFrameCallback) {
        anyVideo.cancelVideoFrameCallback(rvfcId);
      }
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
    };
  }, [video, mediaSrc, loopSelection, inTime, outTime]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  // Debounced Neighbor 7-Frames Loader (runs when paused & neighbor bar open)
  useEffect(() => {
    if (!video || !showNeighbors || isPlaying) return;
    let cancelled = false;
    setNeighborLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const list = await window.framecut.getNeighborFrames(
          video.filePath,
          currentFrame,
          video.fps,
          video.totalFrames,
          3
        );
        if (!cancelled) {
          setNeighborItems(list);
        }
      } catch {
        // superseded or cancelled
      } finally {
        if (!cancelled) setNeighborLoading(false);
      }
    }, 110);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [video, showNeighbors, isPlaying, currentFrame]);

  // Actions: Frame Extraction
  const extractFrameAt = useCallback(
    async (frameNumber: number, timestamp: number) => {
      if (!video || !outputDir) return;
      setExtractBusy(true);
      try {
        const res = await window.framecut.extractFrame({
          videoPath: video.filePath,
          timestamp,
          frameNumber,
          outputDir,
          baseName: video.baseName,
          format: imageFormat,
          quality: imageQuality,
        });
        pushToast({
          kind: 'success',
          title: `프레임 #${frameNumber} 저장 완료`,
          subtitle: res.fileName,
          showFile: res.outputPath,
        });
      } catch (err) {
        pushToast({
          kind: 'error',
          title: '프레임 저장 실패',
          subtitle: err instanceof Error ? err.message : String(err),
        });
      } finally {
        setExtractBusy(false);
      }
    },
    [video, outputDir, imageFormat, imageQuality, pushToast]
  );

  const handleExtractCurrentFrame = useCallback(() => {
    if (!video) return;
    const exactTs = frameToTime(currentFrame, video.fps, video.duration);
    extractFrameAt(currentFrame, exactTs);
  }, [video, currentFrame, extractFrameAt]);

  const handleCopyCurrentFrame = useCallback(async () => {
    if (!video) return;
    setExtractBusy(true);
    try {
      const exactTs = frameToTime(currentFrame, video.fps, video.duration);
      await window.framecut.copyFrameToClipboard(video.filePath, exactTs);
      pushToast({
        kind: 'success',
        title: `프레임 #${currentFrame} 클립보드 복사 완료`,
        subtitle: '원본 화질 PNG가 복사되었습니다 (Ctrl+V로 붙여넣기)',
      });
    } catch (err) {
      pushToast({
        kind: 'error',
        title: '클립보드 복사 실패',
        subtitle: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setExtractBusy(false);
    }
  }, [video, currentFrame, pushToast]);

  // Bookmarks
  const isCurrentBookmarked = useMemo(
    () => bookmarks.some((b) => b.frameNumber === currentFrame),
    [bookmarks, currentFrame]
  );

  const handleToggleBookmark = useCallback(async () => {
    if (!video) return;
    const existing = bookmarks.find((b) => b.frameNumber === currentFrame);
    if (existing) {
      setBookmarks((prev) => prev.filter((b) => b.id !== existing.id));
      return;
    }
    const ts = frameToTime(currentFrame, video.fps, video.duration);
    const id = `bm-${currentFrame}-${Date.now()}`;
    const newBm: BookmarkFrame = { id, frameNumber: currentFrame, timestamp: ts };
    setBookmarks((prev) =>
      [...prev, newBm].sort((a, b) => a.frameNumber - b.frameNumber)
    );
    try {
      const thumb = await window.framecut.getSingleThumb(video.filePath, ts);
      setBookmarks((prev) =>
        prev.map((b) => (b.id === id ? { ...b, thumbDataUrl: thumb } : b))
      );
    } catch {
      // optional
    }
  }, [video, bookmarks, currentFrame]);

  const handleBatchExtractBookmarks = useCallback(async () => {
    if (!video || !outputDir || bookmarks.length === 0) return;
    const jobId = `batch-${Date.now()}`;
    setActiveJob({
      jobId,
      type: 'batch-frames',
      percent: 0,
      message: '북마크 일괄 추출 준비 중...',
    });
    try {
      const res = await window.framecut.batchExtractFrames({
        jobId,
        videoPath: video.filePath,
        frames: bookmarks.map((b) => ({
          frameNumber: b.frameNumber,
          timestamp: b.timestamp,
        })),
        outputDir,
        baseName: video.baseName,
        format: imageFormat,
        quality: imageQuality,
      });
      if (res.cancelled) {
        pushToast({ kind: 'info', title: '일괄 추출이 취소되었습니다' });
      } else {
        pushToast({
          kind: 'success',
          title: `북마크 ${res.outputPaths.length}장 추출 완료`,
          subtitle: res.outputDir,
          openPath: res.outputDir,
        });
      }
    } catch (err) {
      pushToast({
        kind: 'error',
        title: '일괄 추출 실패',
        subtitle: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setActiveJob(null);
    }
  }, [video, outputDir, bookmarks, imageFormat, imageQuality, pushToast]);

  const handleIntervalExtract = useCallback(
    async (mode: 'seconds' | 'frames', step: number) => {
      if (!video || !outputDir || outTime <= inTime) return;
      const jobId = `interval-${Date.now()}`;
      setActiveJob({
        jobId,
        type: 'interval-frames',
        percent: 0,
        message: '구간 등간격 추출 시작...',
      });
      try {
        const res = await window.framecut.intervalExtractFrames({
          jobId,
          videoPath: video.filePath,
          startTime: inTime,
          endTime: outTime,
          mode,
          step,
          fps: video.fps,
          outputDir,
          baseName: video.baseName,
          format: imageFormat,
          quality: imageQuality,
        });
        if (res.cancelled) {
          pushToast({ kind: 'info', title: '등간격 추출이 취소되었습니다' });
        } else {
          pushToast({
            kind: 'success',
            title: `등간격 이미지 ${res.outputPaths.length}장 저장 완료`,
            subtitle: res.outputDir,
            openPath: res.outputDir,
          });
        }
      } catch (err) {
        pushToast({
          kind: 'error',
          title: '등간격 추출 실패',
          subtitle: err instanceof Error ? err.message : String(err),
        });
      } finally {
        setActiveJob(null);
      }
    },
    [video, outputDir, inTime, outTime, imageFormat, imageQuality, pushToast]
  );

  // Actions: Trimming
  const handleSetIn = useCallback(() => {
    if (!video) return;
    const t = frameToTime(currentFrame, video.fps, video.duration);
    setInTime(t);
    if (outTime <= t) {
      setOutTime(video.duration);
    }
  }, [video, currentFrame, outTime]);

  const handleSetOut = useCallback(() => {
    if (!video) return;
    const t = frameToTime(currentFrame, video.fps, video.duration);
    setOutTime(t);
    if (inTime >= t) {
      setInTime(0);
    }
  }, [video, currentFrame, inTime]);

  const handleAddSegment = useCallback(() => {
    if (!video || outTime <= inTime + 0.02) return;
    const startFrame = timeToFrame(inTime, video.fps, video.totalFrames);
    const endFrame = timeToFrame(outTime, video.fps, video.totalFrames);
    const seg: TrimSegment = {
      id: `seg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label: `클립 ${segments.length + 1}`,
      startTime: inTime,
      endTime: outTime,
      startFrame,
      endFrame,
    };
    setSegments((prev) => [...prev, seg]);
    pushToast({
      kind: 'info',
      title: `${seg.label} 추가됨`,
      subtitle: `${formatTimecode(inTime, true)} → ${formatTimecode(outTime, true)}`,
    });
  }, [video, inTime, outTime, segments.length, pushToast]);

  const runTrimExport = useCallback(
    async (targetSegments: TrimSegment[], merge: boolean) => {
      if (!video || !outputDir || targetSegments.length === 0) return;
      const jobId = `trim-${Date.now()}`;
      setActiveJob({
        jobId,
        type: 'trim',
        percent: 0,
        message: '구간 잘라내기 준비 중...',
      });
      try {
        const res = await window.framecut.exportTrim({
          jobId,
          videoPath: video.filePath,
          segments: targetSegments,
          mode: trimMode,
          merge,
          includeAudio: video.hasAudio && includeAudio,
          outputDir,
          baseName: video.baseName,
        });
        if (res.cancelled) {
          pushToast({ kind: 'info', title: '영상 자르기가 취소되었습니다' });
        } else if (res.outputPaths.length === 1) {
          pushToast({
            kind: 'success',
            title: '구간 잘라내기 완료',
            subtitle: res.outputPaths[0].split(/[\\/]/).pop(),
            showFile: res.outputPaths[0],
          });
        } else {
          pushToast({
            kind: 'success',
            title: `클립 ${res.outputPaths.length}개 저장 완료`,
            subtitle: res.outputDir,
            openPath: res.outputDir,
          });
        }
      } catch (err) {
        pushToast({
          kind: 'error',
          title: '영상 자르기 실패',
          subtitle: err instanceof Error ? err.message : String(err),
        });
      } finally {
        setActiveJob(null);
      }
    },
    [video, outputDir, trimMode, includeAudio, pushToast]
  );

  const handleExportCurrentRange = useCallback(() => {
    if (!video || outTime <= inTime + 0.02) return;
    runTrimExport(
      [
        {
          id: 'current',
          label: '선택 구간',
          startTime: inTime,
          endTime: outTime,
          startFrame: timeToFrame(inTime, video.fps, video.totalFrames),
          endFrame: timeToFrame(outTime, video.fps, video.totalFrames),
        },
      ],
      false
    );
  }, [video, inTime, outTime, runTrimExport]);

  const handleCreateProxy = useCallback(async () => {
    if (!video) return;
    const jobId = `proxy-${Date.now()}`;
    setActiveJob({
      jobId,
      type: 'proxy',
      percent: 0,
      message: '브라우저 호환 프리뷰 프록시 생성 중...',
    });
    try {
      const created = await window.framecut.createPreviewProxy(
        jobId,
        video.filePath,
        video.duration
      );
      setProxyPath(created);
      setCodecError(false);
      pushToast({
        kind: 'success',
        title: '호환 프리뷰 준비 완료',
        subtitle: '원본 화질 그대로 추출·자르기가 유지됩니다.',
      });
    } catch (err) {
      pushToast({
        kind: 'error',
        title: '프리뷰 프록시 생성 실패',
        subtitle: err instanceof Error ? err.message : String(err),
      });
    } finally {
      setActiveJob(null);
    }
  }, [video, pushToast]);

  // Global Drag & Drop
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    if (!isDragOver) setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    setIsDragOver(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const filePath = window.framecut.getPathForFile(file);
    if (filePath) {
      await loadVideoFile(filePath);
    }
  };

  // Global Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditing =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        setShowShortcuts(false);
        return;
      }
      if (isEditing) return;

      if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setShowShortcuts((s) => !s);
        return;
      }

      if (!video) return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepFrames(e.shiftKey ? -10 : -1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepFrames(e.shiftKey ? 10 : 1);
      } else if (e.key === 'Home') {
        e.preventDefault();
        seekToFrame(0);
      } else if (e.key === 'End') {
        e.preventDefault();
        seekToFrame(video.totalFrames - 1);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
        const selection = window.getSelection()?.toString();
        if (!selection) {
          e.preventDefault();
          handleCopyCurrentFrame();
        }
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        const k = e.key.toLowerCase();
        if (k === 's') {
          e.preventDefault();
          handleExtractCurrentFrame();
        } else if (k === 'm') {
          e.preventDefault();
          handleToggleBookmark();
        } else if (k === 'f') {
          e.preventDefault();
          setShowNeighbors((v) => !v);
        } else if (k === 'i') {
          e.preventDefault();
          handleSetIn();
        } else if (k === 'o') {
          e.preventDefault();
          handleSetOut();
        } else if (k === 'l') {
          e.preventDefault();
          setLoopSelection((v) => !v);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    video,
    togglePlay,
    stepFrames,
    seekToFrame,
    handleCopyCurrentFrame,
    handleExtractCurrentFrame,
    handleToggleBookmark,
    handleSetIn,
    handleSetOut,
  ]);

  const handleChangeOutputDir = async () => {
    const picked = await window.framecut.selectOutputDirDialog(outputDir || video?.dirPath);
    if (picked) setOutputDir(picked);
  };

  const handleOpenOutputDir = () => {
    if (outputDir) window.framecut.openPathInExplorer(outputDir);
  };

  return (
    <div
      className="h-screen w-screen flex flex-col bg-[#0d0f13] text-slate-100 overflow-hidden relative"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <TopBar
        video={video}
        outputDir={outputDir}
        usingProxy={Boolean(proxyPath)}
        onOpenVideo={handleOpenVideoDialog}
        onChangeOutputDir={handleChangeOutputDir}
        onOpenOutputDir={handleOpenOutputDir}
        onOpenShortcuts={() => setShowShortcuts(true)}
      />

      {!video ? (
        <DropZone
          onOpenFile={handleOpenVideoDialog}
          onSelectPath={loadVideoFile}
          recentFiles={recentFiles}
          onClearRecent={() => {
            setRecentFiles([]);
            localStorage.removeItem(RECENT_STORAGE_KEY);
          }}
          ffmpegMissing={ffmpegMissing}
        />
      ) : (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          {/* Upper Workspace: Video Stage + Right Inspector Panel */}
          <div className="flex-1 flex min-h-0 overflow-hidden">
            <VideoStage
              video={video}
              mediaSrc={mediaSrc}
              videoRef={videoRef}
              currentTime={currentTime}
              currentFrame={currentFrame}
              isPlaying={isPlaying}
              playbackRate={playbackRate}
              muted={muted}
              loopSelection={loopSelection}
              isBookmarked={isCurrentBookmarked}
              showNeighbors={showNeighbors}
              codecError={codecError}
              proxyBusy={activeJob?.type === 'proxy'}
              extractBusy={extractBusy || Boolean(activeJob)}
              onTogglePlay={togglePlay}
              onStepFrames={stepFrames}
              onSeekToTime={seekToTime}
              onSeekToFrame={seekToFrame}
              onJumpToStart={() => seekToTime(inTime > 0 && currentTime > inTime ? inTime : 0)}
              onJumpToEnd={() =>
                seekToTime(
                  outTime < video.duration && currentTime < outTime ? outTime : video.duration
                )
              }
              onSetPlaybackRate={setPlaybackRate}
              onToggleMute={() => setMuted((m) => !m)}
              onSetIn={handleSetIn}
              onSetOut={handleSetOut}
              onToggleLoop={() => setLoopSelection((l) => !l)}
              onToggleBookmark={handleToggleBookmark}
              onToggleNeighbors={() => setShowNeighbors((s) => !s)}
              onExtractCurrentFrame={handleExtractCurrentFrame}
              onCopyCurrentFrame={handleCopyCurrentFrame}
              onVideoError={() => setCodecError(true)}
              onVideoLoaded={() => setCodecError(false)}
              onCreateProxy={handleCreateProxy}
            />

            {/* Right Inspector Sidebar */}
            <aside className="w-[330px] shrink-0 bg-[#12151c] border-l border-white/8 flex flex-col min-h-0">
              <div className="grid grid-cols-2 p-1.5 gap-1 bg-[#0d1016] border-b border-white/8 shrink-0">
                <button
                  type="button"
                  onClick={() => setActiveTab('frame')}
                  className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    activeTab === 'frame'
                      ? 'bg-sky-500/18 text-sky-300 border border-sky-400/40'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  <Camera className="w-3.5 h-3.5" />
                  프레임 추출
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('trim')}
                  className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    activeTab === 'trim'
                      ? 'bg-amber-500/18 text-amber-300 border border-amber-400/40'
                      : 'text-slate-400 hover:text-slate-200 border border-transparent'
                  }`}
                >
                  <Scissors className="w-3.5 h-3.5" />
                  구간 자르기
                </button>
              </div>

              {activeTab === 'frame' ? (
                <FramePanel
                  video={video}
                  currentFrame={currentFrame}
                  currentTime={currentTime}
                  inTime={inTime}
                  outTime={outTime}
                  format={imageFormat}
                  quality={imageQuality}
                  bookmarks={bookmarks}
                  busy={extractBusy || Boolean(activeJob)}
                  onChangeFormat={setImageFormat}
                  onChangeQuality={setImageQuality}
                  onExtractCurrent={handleExtractCurrentFrame}
                  onCopyCurrent={handleCopyCurrentFrame}
                  onToggleBookmark={handleToggleBookmark}
                  onSelectBookmark={(bm) => seekToFrame(bm.frameNumber)}
                  onRemoveBookmark={(id) =>
                    setBookmarks((prev) => prev.filter((b) => b.id !== id))
                  }
                  onClearBookmarks={() => setBookmarks([])}
                  onBatchExtractBookmarks={handleBatchExtractBookmarks}
                  onIntervalExtract={handleIntervalExtract}
                />
              ) : (
                <TrimPanel
                  video={video}
                  inTime={inTime}
                  outTime={outTime}
                  trimMode={trimMode}
                  includeAudio={includeAudio}
                  mergeClips={mergeClips}
                  segments={segments}
                  busy={extractBusy || Boolean(activeJob)}
                  onChangeTrimMode={setTrimMode}
                  onToggleIncludeAudio={() => setIncludeAudio((a) => !a)}
                  onToggleMergeClips={() => setMergeClips((m) => !m)}
                  onResetSelection={() => {
                    setInTime(0);
                    setOutTime(video.duration);
                  }}
                  onAddSegment={handleAddSegment}
                  onSelectSegment={(seg) => {
                    setInTime(seg.startTime);
                    setOutTime(seg.endTime);
                    seekToTime(seg.startTime);
                  }}
                  onRemoveSegment={(id) =>
                    setSegments((prev) => prev.filter((s) => s.id !== id))
                  }
                  onClearSegments={() => setSegments([])}
                  onExportCurrentRange={handleExportCurrentRange}
                  onExportSegments={() => runTrimExport(segments, mergeClips)}
                />
              )}
            </aside>
          </div>

          {/* Neighbor 7-Frame Precision Strip */}
          {showNeighbors && (
            <NeighborFrames
              items={neighborItems}
              loading={neighborLoading}
              currentFrame={currentFrame}
              onSelectFrame={seekToFrame}
              onQuickSaveFrame={extractFrameAt}
              onClose={() => setShowNeighbors(false)}
            />
          )}

          {/* Bottom Interactive Timeline */}
          <Timeline
            duration={video.duration}
            fps={video.fps}
            currentTime={currentTime}
            inTime={inTime}
            outTime={outTime}
            thumbnails={thumbnails}
            bookmarks={bookmarks}
            segments={segments}
            onSeek={seekToTime}
            onStepFrames={stepFrames}
            onChangeIn={setInTime}
            onChangeOut={setOutTime}
            onSelectBookmark={(bm) => seekToFrame(bm.frameNumber)}
          />
        </div>
      )}

      {/* Active Background Job Progress Bar */}
      {activeJob && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[440px] max-w-[92vw] rounded-2xl bg-[#161b26]/95 backdrop-blur-md border border-sky-400/35 shadow-2xl p-3.5">
          <div className="flex items-center justify-between gap-3 mb-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-white min-w-0">
              <Loader2 className="w-4 h-4 text-sky-400 animate-spin shrink-0" />
              <span className="truncate">{activeJob.message}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-bold text-sky-300 tabular-nums">
                {activeJob.percent}%
              </span>
              <button
                type="button"
                onClick={() => window.framecut.cancelJob(activeJob.jobId)}
                className="px-2 py-0.5 rounded-md bg-rose-500/20 hover:bg-rose-500/35 text-rose-300 text-[11px] font-medium cursor-pointer"
              >
                취소
              </button>
            </div>
          </div>
          <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div
              style={{ width: `${Math.max(2, activeJob.percent)}%` }}
              className="h-full bg-gradient-to-r from-sky-400 to-indigo-400 transition-all duration-150"
            />
          </div>
        </div>
      )}

      {/* Toast Notifications */}
      <div className="fixed bottom-4 right-4 z-40 flex flex-col gap-2 w-80 pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-xl border p-3 shadow-2xl backdrop-blur-md flex items-start gap-2.5 ${
              t.kind === 'error'
                ? 'bg-rose-950/90 border-rose-500/40'
                : t.kind === 'success'
                  ? 'bg-[#121a22]/95 border-emerald-500/40'
                  : 'bg-[#151a24]/95 border-sky-500/30'
            }`}
          >
            {t.kind === 'error' ? (
              <XCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            )}
            <div className="flex-1 min-w-0">
              <div className="text-xs font-semibold text-white">{t.title}</div>
              {t.subtitle && (
                <div className="text-[11px] text-slate-400 truncate mt-0.5">
                  {t.subtitle}
                </div>
              )}
              {(t.showFile || t.openPath) && (
                <button
                  type="button"
                  onClick={() => {
                    if (t.showFile) window.framecut.showItemInFolder(t.showFile);
                    else if (t.openPath) window.framecut.openPathInExplorer(t.openPath);
                  }}
                  className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-sky-300 hover:text-sky-200 cursor-pointer"
                >
                  <ExternalLink className="w-3 h-3" />
                  탐색기에서 열기
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
              className="text-slate-500 hover:text-slate-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>

      {/* Global Drag-Over Overlay */}
      {isDragOver && (
        <div className="fixed inset-0 z-50 bg-sky-950/70 backdrop-blur-sm border-4 border-dashed border-sky-400 flex items-center justify-center pointer-events-none">
          <div className="rounded-2xl bg-[#101520]/95 border border-sky-400/50 px-8 py-6 text-center shadow-2xl">
            <Film className="w-10 h-10 text-sky-400 mx-auto mb-3" />
            <div className="text-lg font-bold text-white">여기에 동영상을 놓아주세요</div>
            <div className="text-xs text-slate-300 mt-1">
              현재 창에서 즉시 불러옵니다
            </div>
          </div>
        </div>
      )}

      {showShortcuts && <ShortcutsModal onClose={() => setShowShortcuts(false)} />}
    </div>
  );
}

export default App;
