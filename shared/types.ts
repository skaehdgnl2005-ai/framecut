export type ImageFormat = 'png' | 'jpg' | 'webp';

export type TrimMode = 'lossless' | 'accurate';

export interface VideoMetadata {
  filePath: string;
  fileName: string;
  baseName: string;
  ext: string;
  dirPath: string;
  duration: number;
  width: number;
  height: number;
  fps: number;
  fpsLabel: string;
  totalFrames: number;
  codec: string;
  audioCodec: string | null;
  hasAudio: boolean;
  bitrate: number;
  fileSize: number;
  defaultOutputDir: string;
}

export interface ExtractFrameOptions {
  videoPath: string;
  timestamp: number;
  frameNumber: number;
  outputDir: string;
  baseName: string;
  format: ImageFormat;
  quality: number;
}

export interface ExtractFrameResult {
  outputPath: string;
  fileName: string;
  frameNumber: number;
  timestamp: number;
}

export interface BatchExtractFramesOptions {
  jobId: string;
  videoPath: string;
  frames: Array<{ frameNumber: number; timestamp: number }>;
  outputDir: string;
  baseName: string;
  format: ImageFormat;
  quality: number;
}

export interface IntervalExtractOptions {
  jobId: string;
  videoPath: string;
  startTime: number;
  endTime: number;
  mode: 'seconds' | 'frames';
  step: number;
  fps: number;
  outputDir: string;
  baseName: string;
  format: ImageFormat;
  quality: number;
}

export interface NeighborFrameItem {
  offset: number;
  frameNumber: number;
  timestamp: number;
  dataUrl: string;
}

export interface TimelineThumbnail {
  timestamp: number;
  dataUrl: string;
}

export interface TrimSegment {
  id: string;
  label: string;
  startTime: number;
  endTime: number;
  startFrame: number;
  endFrame: number;
}

export interface TrimExportOptions {
  jobId: string;
  videoPath: string;
  segments: TrimSegment[];
  mode: TrimMode;
  merge: boolean;
  includeAudio: boolean;
  outputDir: string;
  baseName: string;
}

export interface JobProgressEvent {
  jobId: string;
  type: 'trim' | 'batch-frames' | 'interval-frames' | 'proxy';
  percent: number;
  message: string;
  currentItem?: number;
  totalItems?: number;
}

export interface ExportResult {
  outputPaths: string[];
  outputDir: string;
  cancelled?: boolean;
}

export interface BookmarkFrame {
  id: string;
  frameNumber: number;
  timestamp: number;
  thumbDataUrl?: string;
}

export interface FrameCutAPI {
  getPathForFile: (file: File) => string;
  openVideoDialog: () => Promise<string | null>;
  selectOutputDirDialog: (defaultPath?: string) => Promise<string | null>;
  openPathInExplorer: (targetPath: string) => Promise<void>;
  showItemInFolder: (filePath: string) => Promise<void>;
  probeVideo: (filePath: string) => Promise<VideoMetadata>;
  getMediaUrl: (filePath: string) => string;
  generateFilmstrip: (filePath: string, duration: number, count?: number) => Promise<TimelineThumbnail[]>;
  getNeighborFrames: (
    filePath: string,
    centerFrame: number,
    fps: number,
    totalFrames: number,
    radius?: number
  ) => Promise<NeighborFrameItem[]>;
  getSingleThumb: (filePath: string, timestamp: number) => Promise<string>;
  extractFrame: (options: ExtractFrameOptions) => Promise<ExtractFrameResult>;
  copyFrameToClipboard: (videoPath: string, timestamp: number) => Promise<{ ok: boolean }>;
  batchExtractFrames: (options: BatchExtractFramesOptions) => Promise<ExportResult>;
  intervalExtractFrames: (options: IntervalExtractOptions) => Promise<ExportResult>;
  exportTrim: (options: TrimExportOptions) => Promise<ExportResult>;
  createPreviewProxy: (jobId: string, videoPath: string, duration: number) => Promise<string>;
  cancelJob: (jobId: string) => Promise<void>;
  onJobProgress: (callback: (event: JobProgressEvent) => void) => () => void;
  checkFfmpeg: () => Promise<{ ffmpeg: boolean; ffprobe: boolean }>;
}

declare global {
  interface Window {
    framecut: FrameCutAPI;
  }
}
