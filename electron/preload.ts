import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type {
  BatchExtractFramesOptions,
  ExtractFrameOptions,
  FrameCutAPI,
  IntervalExtractOptions,
  JobProgressEvent,
  TrimExportOptions,
} from '../shared/types';

const api: FrameCutAPI = {
  getPathForFile: (file: File) => webUtils.getPathForFile(file),
  openVideoDialog: () => ipcRenderer.invoke('dialog:openVideo'),
  selectOutputDirDialog: (defaultPath?: string) =>
    ipcRenderer.invoke('dialog:selectOutputDir', defaultPath),
  openPathInExplorer: (targetPath: string) =>
    ipcRenderer.invoke('shell:openPath', targetPath),
  showItemInFolder: (filePath: string) =>
    ipcRenderer.invoke('shell:showItemInFolder', filePath),
  probeVideo: (filePath: string) => ipcRenderer.invoke('ffmpeg:probe', filePath),
  getMediaUrl: (filePath: string) =>
    `media://local?path=${encodeURIComponent(filePath)}`,
  generateFilmstrip: (filePath: string, duration: number, count?: number) =>
    ipcRenderer.invoke('ffmpeg:filmstrip', filePath, duration, count),
  getNeighborFrames: (
    filePath: string,
    centerFrame: number,
    fps: number,
    totalFrames: number,
    radius?: number
  ) =>
    ipcRenderer.invoke(
      'ffmpeg:neighbors',
      filePath,
      centerFrame,
      fps,
      totalFrames,
      radius
    ),
  getSingleThumb: (filePath: string, timestamp: number) =>
    ipcRenderer.invoke('ffmpeg:singleThumb', filePath, timestamp),
  extractFrame: (options: ExtractFrameOptions) =>
    ipcRenderer.invoke('ffmpeg:extractFrame', options),
  copyFrameToClipboard: (videoPath: string, timestamp: number) =>
    ipcRenderer.invoke('ffmpeg:copyFrame', videoPath, timestamp),
  batchExtractFrames: (options: BatchExtractFramesOptions) =>
    ipcRenderer.invoke('ffmpeg:batchExtract', options),
  intervalExtractFrames: (options: IntervalExtractOptions) =>
    ipcRenderer.invoke('ffmpeg:intervalExtract', options),
  exportTrim: (options: TrimExportOptions) =>
    ipcRenderer.invoke('ffmpeg:exportTrim', options),
  createPreviewProxy: (jobId: string, videoPath: string, duration: number) =>
    ipcRenderer.invoke('ffmpeg:createProxy', jobId, videoPath, duration),
  cancelJob: (jobId: string) => ipcRenderer.invoke('ffmpeg:cancelJob', jobId),
  onJobProgress: (callback: (event: JobProgressEvent) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, data: JobProgressEvent) => {
      callback(data);
    };
    ipcRenderer.on('job:progress', listener);
    return () => {
      ipcRenderer.removeListener('job:progress', listener);
    };
  },
  checkFfmpeg: () => ipcRenderer.invoke('ffmpeg:check'),
};

contextBridge.exposeInMainWorld('framecut', api);
