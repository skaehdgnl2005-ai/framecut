import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  nativeImage,
  protocol,
  shell,
} from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import {
  batchExtractFrames,
  cancelJob,
  checkFfmpegInstalled,
  createPreviewProxy,
  exportTrimSegments,
  extractFrameBufferPng,
  extractSingleFrame,
  extractSingleThumbDataUrl,
  generateFilmstrip,
  getNeighborFrames,
  intervalExtractFrames,
  probeVideo,
} from './ffmpegService';
import type {
  BatchExtractFramesOptions,
  ExtractFrameOptions,
  IntervalExtractOptions,
  JobProgressEvent,
  TrimExportOptions,
} from '../shared/types';

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'media',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      bypassCSP: true,
    },
  },
]);

let mainWindow: BrowserWindow | null = null;

function getMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  const map: Record<string, string> = {
    '.mp4': 'video/mp4',
    '.m4v': 'video/mp4',
    '.webm': 'video/webm',
    '.mov': 'video/quicktime',
    '.mkv': 'video/x-matroska',
    '.avi': 'video/x-msvideo',
    '.ogg': 'video/ogg',
    '.ogv': 'video/ogg',
    '.ts': 'video/mp2t',
  };
  return map[ext] ?? 'application/octet-stream';
}

function registerMediaProtocol() {
  protocol.handle('media', async (request) => {
    try {
      const url = new URL(request.url);
      const rawPath = url.searchParams.get('path');
      if (!rawPath) {
        return new Response('Missing path', { status: 400 });
      }
      const filePath = rawPath;
      if (!fs.existsSync(filePath)) {
        return new Response('Not found', { status: 404 });
      }

      const stat = fs.statSync(filePath);
      const totalSize = stat.size;
      const mime = getMimeType(filePath);
      const rangeHeader = request.headers.get('range');

      if (rangeHeader) {
        const match = rangeHeader.match(/bytes=(\d*)-(\d*)/);
        if (match) {
          const start = match[1] ? Number(match[1]) : 0;
          const end = match[2] ? Math.min(Number(match[2]), totalSize - 1) : totalSize - 1;
          if (start >= totalSize || start > end) {
            return new Response(null, {
              status: 416,
              headers: { 'Content-Range': `bytes */${totalSize}` },
            });
          }
          const chunkSize = end - start + 1;
          const nodeStream = fs.createReadStream(filePath, { start, end });
          const webStream = Readable.toWeb(nodeStream) as ReadableStream;
          return new Response(webStream, {
            status: 206,
            headers: {
              'Content-Range': `bytes ${start}-${end}/${totalSize}`,
              'Accept-Ranges': 'bytes',
              'Content-Length': String(chunkSize),
              'Content-Type': mime,
              'Cache-Control': 'no-cache',
            },
          });
        }
      }

      const nodeStream = fs.createReadStream(filePath);
      const webStream = Readable.toWeb(nodeStream) as ReadableStream;
      return new Response(webStream, {
        status: 200,
        headers: {
          'Accept-Ranges': 'bytes',
          'Content-Length': String(totalSize),
          'Content-Type': mime,
          'Cache-Control': 'no-cache',
        },
      });
    } catch (err) {
      console.error('[media protocol error]', err);
      return new Response('Internal error', { status: 500 });
    }
  });
}

function sendProgress(event: JobProgressEvent) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('job:progress', event);
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1080,
    minHeight: 720,
    backgroundColor: '#0d0f13',
    title: 'FrameCut — 정밀 프레임 추출 & 구간 자르기',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerIpcHandlers() {
  ipcMain.handle('dialog:openVideo', async () => {
    const res = await dialog.showOpenDialog({
      title: '동영상 파일 열기',
      properties: ['openFile'],
      filters: [
        {
          name: '동영상 파일',
          extensions: ['mp4', 'mov', 'mkv', 'webm', 'avi', 'm4v', 'ts', 'mts', 'flv', 'wmv'],
        },
        { name: '모든 파일', extensions: ['*'] },
      ],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return res.filePaths[0];
  });

  ipcMain.handle('dialog:selectOutputDir', async (_ev, defaultPath?: string) => {
    const res = await dialog.showOpenDialog({
      title: '저장 폴더 선택',
      defaultPath: defaultPath && fs.existsSync(defaultPath) ? defaultPath : undefined,
      properties: ['openDirectory', 'createDirectory'],
    });
    if (res.canceled || res.filePaths.length === 0) return null;
    return res.filePaths[0];
  });

  ipcMain.handle('shell:openPath', async (_ev, targetPath: string) => {
    fs.mkdirSync(targetPath, { recursive: true });
    await shell.openPath(targetPath);
  });

  ipcMain.handle('shell:showItemInFolder', async (_ev, filePath: string) => {
    shell.showItemInFolder(filePath);
  });

  ipcMain.handle('ffmpeg:check', () => checkFfmpegInstalled());
  ipcMain.handle('ffmpeg:probe', (_ev, filePath: string) => probeVideo(filePath));
  ipcMain.handle('ffmpeg:filmstrip', (_ev, filePath: string, duration: number, count?: number) =>
    generateFilmstrip(filePath, duration, count)
  );
  ipcMain.handle(
    'ffmpeg:neighbors',
    (_ev, filePath: string, centerFrame: number, fps: number, totalFrames: number, radius?: number) =>
      getNeighborFrames(filePath, centerFrame, fps, totalFrames, radius)
  );
  ipcMain.handle('ffmpeg:singleThumb', (_ev, filePath: string, timestamp: number) =>
    extractSingleThumbDataUrl(filePath, timestamp, 180)
  );
  ipcMain.handle('ffmpeg:extractFrame', (_ev, options: ExtractFrameOptions) =>
    extractSingleFrame(options)
  );
  ipcMain.handle('ffmpeg:copyFrame', async (_ev, videoPath: string, timestamp: number) => {
    const pngBuf = await extractFrameBufferPng(videoPath, timestamp);
    const img = nativeImage.createFromBuffer(pngBuf);
    clipboard.writeImage(img);
    return { ok: true };
  });
  ipcMain.handle('ffmpeg:batchExtract', (_ev, options: BatchExtractFramesOptions) =>
    batchExtractFrames(options, sendProgress)
  );
  ipcMain.handle('ffmpeg:intervalExtract', (_ev, options: IntervalExtractOptions) =>
    intervalExtractFrames(options, sendProgress)
  );
  ipcMain.handle('ffmpeg:exportTrim', (_ev, options: TrimExportOptions) =>
    exportTrimSegments(options, sendProgress)
  );
  ipcMain.handle('ffmpeg:createProxy', (_ev, jobId: string, videoPath: string, duration: number) =>
    createPreviewProxy(jobId, videoPath, duration, sendProgress)
  );
  ipcMain.handle('ffmpeg:cancelJob', (_ev, jobId: string) => {
    cancelJob(jobId);
  });
}

app.whenReady().then(() => {
  registerMediaProtocol();
  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
