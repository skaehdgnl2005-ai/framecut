import { spawn, ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type {
  BatchExtractFramesOptions,
  ExportResult,
  ExtractFrameOptions,
  ExtractFrameResult,
  ImageFormat,
  IntervalExtractOptions,
  JobProgressEvent,
  NeighborFrameItem,
  TimelineThumbnail,
  TrimExportOptions,
  VideoMetadata,
} from '../shared/types';

type ProgressCallback = (event: JobProgressEvent) => void;

const activeJobs = new Map<string, { proc?: ChildProcess; cancelled: boolean }>();
let activeNeighborProc: ChildProcess | null = null;

function sanitizeFileSegment(input: string): string {
  return input.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim() || 'output';
}

export function formatTimecodeForFile(seconds: number): string {
  const safe = Math.max(0, seconds);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const pad3 = (n: number) => String(n).padStart(3, '0');
  return `${pad2(h)}-${pad2(m)}-${pad2(s)}_${pad3(ms)}`;
}

function getUniqueFilePath(dir: string, fileName: string): string {
  const parsed = path.parse(fileName);
  let candidate = path.join(dir, fileName);
  let idx = 1;
  while (fs.existsSync(candidate)) {
    candidate = path.join(dir, `${parsed.name}_${idx}${parsed.ext}`);
    idx += 1;
  }
  return candidate;
}

function parseFraction(frac?: string): number {
  if (!frac || frac === '0/0') return 0;
  const parts = frac.split('/');
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    if (den > 0 && Number.isFinite(num / den)) {
      return num / den;
    }
  }
  const n = Number(frac);
  return Number.isFinite(n) ? n : 0;
}

function formatFpsLabel(fps: number): string {
  if (!Number.isFinite(fps) || fps <= 0) return '30';
  if (Math.abs(fps - Math.round(fps)) < 0.01) {
    return String(Math.round(fps));
  }
  return fps.toFixed(2);
}

function parseFfmpegTime(line: string): number | null {
  const match = line.match(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!match) return null;
  return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
}

function runCommandBuffer(
  cmd: string,
  args: string[],
  jobId?: string,
  onStderrLine?: (line: string) => void
): Promise<{ stdout: Buffer; stderr: string }> {
  return new Promise((resolve, reject) => {
    const proc = spawn(cmd, args, { windowsHide: true });
    if (jobId) {
      const entry = activeJobs.get(jobId);
      if (entry?.cancelled) {
        proc.kill();
        reject(new Error('CANCELLED'));
        return;
      }
      activeJobs.set(jobId, { proc, cancelled: false });
    }

    const stdoutChunks: Buffer[] = [];
    let stderr = '';
    let lineBuf = '';

    proc.stdout.on('data', (chunk: Buffer) => {
      stdoutChunks.push(chunk);
    });

    proc.stderr.on('data', (chunk: Buffer) => {
      const text = chunk.toString('utf8');
      stderr += text;
      if (onStderrLine) {
        lineBuf += text;
        const lines = lineBuf.split(/[\r\n]+/);
        lineBuf = lines.pop() ?? '';
        for (const l of lines) {
          if (l.trim()) onStderrLine(l);
        }
      }
    });

    proc.on('error', (err) => {
      reject(err);
    });

    proc.on('close', (code) => {
      if (jobId && activeJobs.get(jobId)?.cancelled) {
        reject(new Error('CANCELLED'));
        return;
      }
      if (code === 0) {
        resolve({ stdout: Buffer.concat(stdoutChunks), stderr });
      } else {
        const tail = stderr.trim().split('\n').slice(-6).join('\n');
        reject(new Error(`${cmd} exited with code ${code}\n${tail}`));
      }
    });
  });
}

export async function checkFfmpegInstalled(): Promise<{ ffmpeg: boolean; ffprobe: boolean }> {
  const check = async (bin: string) => {
    try {
      await runCommandBuffer(bin, ['-version']);
      return true;
    } catch {
      return false;
    }
  };
  const [ffmpeg, ffprobe] = await Promise.all([check('ffmpeg'), check('ffprobe')]);
  return { ffmpeg, ffprobe };
}

export async function probeVideo(filePath: string): Promise<VideoMetadata> {
  if (!fs.existsSync(filePath)) {
    throw new Error(`파일을 찾을 수 없습니다: ${filePath}`);
  }

  const args = [
    '-v',
    'quiet',
    '-print_format',
    'json',
    '-show_format',
    '-show_streams',
    filePath,
  ];
  const { stdout } = await runCommandBuffer('ffprobe', args);
  const parsed = JSON.parse(stdout.toString('utf8'));

  const streams: Array<Record<string, unknown>> = parsed.streams ?? [];
  const videoStream = streams.find((s) => s.codec_type === 'video');
  const audioStream = streams.find((s) => s.codec_type === 'audio');
  const format = parsed.format ?? {};

  if (!videoStream) {
    throw new Error('동영상 스트림이 포함되지 않은 파일입니다.');
  }

  const avgFps = parseFraction(videoStream.avg_frame_rate as string | undefined);
  const rFps = parseFraction(videoStream.r_frame_rate as string | undefined);
  // Prefer avg_frame_rate when sensible; fall back to r_frame_rate; default 30
  let fps = avgFps > 0 && avgFps <= 240 ? avgFps : rFps > 0 && rFps <= 240 ? rFps : 30;
  if (!Number.isFinite(fps) || fps <= 0) fps = 30;

  const durationRaw =
    Number(format.duration) ||
    Number(videoStream.duration) ||
    0;
  const duration = Number.isFinite(durationRaw) && durationRaw > 0 ? durationRaw : 0;

  const nbFrames = Number(videoStream.nb_frames);
  const totalFrames =
    Number.isFinite(nbFrames) && nbFrames > 0
      ? nbFrames
      : Math.max(1, Math.round(duration * fps));

  const stat = fs.statSync(filePath);
  const parsedPath = path.parse(filePath);

  return {
    filePath,
    fileName: parsedPath.base,
    baseName: parsedPath.name,
    ext: parsedPath.ext.toLowerCase(),
    dirPath: parsedPath.dir,
    duration,
    width: Number(videoStream.width) || 0,
    height: Number(videoStream.height) || 0,
    fps,
    fpsLabel: formatFpsLabel(fps),
    totalFrames,
    codec: String(videoStream.codec_name ?? 'unknown').toUpperCase(),
    audioCodec: audioStream ? String(audioStream.codec_name ?? 'unknown').toUpperCase() : null,
    hasAudio: Boolean(audioStream),
    bitrate: Number(format.bit_rate) || 0,
    fileSize: stat.size,
    defaultOutputDir: path.join(parsedPath.dir, 'FrameCut_output'),
  };
}

function buildImageEncodingArgs(format: ImageFormat, quality: number): string[] {
  const q = Math.max(1, Math.min(100, Math.round(quality)));
  if (format === 'png') {
    return ['-c:v', 'png'];
  }
  if (format === 'webp') {
    return ['-c:v', 'libwebp', '-quality', String(q)];
  }
  // JPG: ffmpeg qscale:v goes 2 (best) .. 31 (worst)
  const qv = Math.max(2, Math.min(31, Math.round(31 - ((q - 1) / 99) * 29)));
  return ['-c:v', 'mjpeg', '-q:v', String(qv)];
}

// ffmpeg's -ss drops every frame whose PTS is earlier than the seek point, so seeking even slightly
// past a frame returns the next one. Aim 2ms early: enough to absorb float error and containers that
// round PTS to 1ms (mkv/webm), and still under half a frame at 240fps.
const SEEK_MARGIN = 0.002;

function seekTimeForFrame(timestamp: number): number {
  return Math.max(0, timestamp - SEEK_MARGIN);
}

function buildHybridSeekArgs(videoPath: string, timestamp: number): string[] {
  const target = seekTimeForFrame(timestamp);
  const fastSeek = Math.max(0, target - 1.5);
  const accurateSeek = Math.max(0, target - fastSeek);

  const args: string[] = ['-y', '-hide_banner', '-loglevel', 'error'];
  if (fastSeek > 0) {
    args.push('-ss', fastSeek.toFixed(6));
  }
  args.push('-i', videoPath);
  if (accurateSeek > 0) {
    args.push('-ss', accurateSeek.toFixed(6));
  }
  return args;
}

export async function extractSingleFrame(
  options: ExtractFrameOptions,
  jobId?: string
): Promise<ExtractFrameResult> {
  fs.mkdirSync(options.outputDir, { recursive: true });
  const ext = options.format === 'jpg' ? 'jpg' : options.format;
  const framePad = String(Math.max(0, Math.round(options.frameNumber))).padStart(6, '0');
  const tc = formatTimecodeForFile(options.timestamp);
  const safeBase = sanitizeFileSegment(options.baseName);
  const rawName = `${safeBase}_f${framePad}_${tc}.${ext}`;
  const outputPath = getUniqueFilePath(options.outputDir, rawName);

  const args = [
    ...buildHybridSeekArgs(options.videoPath, options.timestamp),
    '-frames:v',
    '1',
    ...buildImageEncodingArgs(options.format, options.quality),
    outputPath,
  ];

  await runCommandBuffer('ffmpeg', args, jobId);
  // ffmpeg exits 0 without writing a file when the seek point is past the last frame
  if (!fs.existsSync(outputPath)) {
    throw new Error(`프레임 #${options.frameNumber}을 찾을 수 없습니다.`);
  }

  return {
    outputPath,
    fileName: path.basename(outputPath),
    frameNumber: options.frameNumber,
    timestamp: options.timestamp,
  };
}

export async function extractFrameBufferPng(videoPath: string, timestamp: number): Promise<Buffer> {
  const args = [
    ...buildHybridSeekArgs(videoPath, timestamp),
    '-frames:v',
    '1',
    '-f',
    'image2pipe',
    '-vcodec',
    'png',
    'pipe:1',
  ];
  const { stdout } = await runCommandBuffer('ffmpeg', args);
  return stdout;
}

export async function extractSingleThumbDataUrl(
  videoPath: string,
  timestamp: number,
  width = 200
): Promise<string> {
  const args = [
    '-hide_banner',
    '-loglevel',
    'error',
    '-ss',
    seekTimeForFrame(timestamp).toFixed(6),
    '-i',
    videoPath,
    '-frames:v',
    '1',
    '-vf',
    `scale=${width}:-2`,
    '-f',
    'image2pipe',
    '-vcodec',
    'mjpeg',
    '-q:v',
    '6',
    'pipe:1',
  ];
  const { stdout } = await runCommandBuffer('ffmpeg', args);
  return `data:image/jpeg;base64,${stdout.toString('base64')}`;
}

export async function generateFilmstrip(
  videoPath: string,
  duration: number,
  count = 20
): Promise<TimelineThumbnail[]> {
  if (duration <= 0) return [];
  const safeCount = Math.max(6, Math.min(36, count));
  const timestamps: number[] = [];
  for (let i = 0; i < safeCount; i++) {
    const ratio = (i + 0.5) / safeCount;
    timestamps.push(Math.min(Math.max(0, duration - 0.05), ratio * duration));
  }

  const results: TimelineThumbnail[] = new Array(timestamps.length);
  const concurrency = 4;
  let cursor = 0;

  async function worker() {
    while (cursor < timestamps.length) {
      const idx = cursor++;
      const ts = timestamps[idx];
      try {
        const dataUrl = await extractSingleThumbDataUrl(videoPath, ts, 160);
        results[idx] = { timestamp: ts, dataUrl };
      } catch {
        results[idx] = { timestamp: ts, dataUrl: '' };
      }
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  return results.filter((item) => item && item.dataUrl);
}

export async function getNeighborFrames(
  videoPath: string,
  centerFrame: number,
  fps: number,
  totalFrames: number,
  radius = 3
): Promise<NeighborFrameItem[]> {
  if (activeNeighborProc) {
    try {
      activeNeighborProc.kill();
    } catch {
      // ignore
    }
    activeNeighborProc = null;
  }

  const safeFps = fps > 0 ? fps : 30;
  const maxFrame = Math.max(0, totalFrames - 1);
  const startFrame = Math.max(0, centerFrame - radius);
  const endFrame = Math.min(maxFrame, centerFrame + radius);
  const frameCount = endFrame - startFrame + 1;
  if (frameCount <= 0) return [];

  const startTs = seekTimeForFrame(startFrame / safeFps);
  const fastSeek = Math.max(0, startTs - 1.5);
  const accurateSeek = Math.max(0, startTs - fastSeek);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'framecut-nb-'));
  const pattern = path.join(tmpDir, 'f_%03d.jpg');

  const args: string[] = ['-y', '-hide_banner', '-loglevel', 'error'];
  if (fastSeek > 0) args.push('-ss', fastSeek.toFixed(6));
  args.push('-i', videoPath);
  if (accurateSeek > 0) args.push('-ss', accurateSeek.toFixed(6));
  args.push(
    '-frames:v',
    String(frameCount),
    '-vf',
    'scale=240:-2',
    '-q:v',
    '5',
    pattern
  );

  try {
    await new Promise<void>((resolve, reject) => {
      const proc = spawn('ffmpeg', args, { windowsHide: true });
      activeNeighborProc = proc;
      let stderr = '';
      proc.stderr.on('data', (c: Buffer) => {
        stderr += c.toString('utf8');
      });
      proc.on('error', reject);
      proc.on('close', (code) => {
        if (activeNeighborProc === proc) activeNeighborProc = null;
        if (code === 0) resolve();
        else reject(new Error(stderr || `ffmpeg neighbor exited ${code}`));
      });
    });

    const items: NeighborFrameItem[] = [];
    for (let i = 0; i < frameCount; i++) {
      const file = path.join(tmpDir, `f_${String(i + 1).padStart(3, '0')}.jpg`);
      if (fs.existsSync(file)) {
        const buf = fs.readFileSync(file);
        const frameNumber = startFrame + i;
        items.push({
          offset: frameNumber - centerFrame,
          frameNumber,
          timestamp: frameNumber / safeFps,
          dataUrl: `data:image/jpeg;base64,${buf.toString('base64')}`,
        });
      }
    }
    return items;
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

export async function batchExtractFrames(
  options: BatchExtractFramesOptions,
  onProgress: ProgressCallback
): Promise<ExportResult> {
  const { jobId, frames, outputDir } = options;
  activeJobs.set(jobId, { cancelled: false });
  fs.mkdirSync(outputDir, { recursive: true });
  const outputPaths: string[] = [];

  try {
    for (let i = 0; i < frames.length; i++) {
      if (activeJobs.get(jobId)?.cancelled) {
        return { outputPaths, outputDir, cancelled: true };
      }
      const f = frames[i];
      onProgress({
        jobId,
        type: 'batch-frames',
        percent: Math.round((i / frames.length) * 100),
        message: `프레임 #${f.frameNumber} 추출 중 (${i + 1}/${frames.length})`,
        currentItem: i + 1,
        totalItems: frames.length,
      });

      const res = await extractSingleFrame(
        {
          videoPath: options.videoPath,
          timestamp: f.timestamp,
          frameNumber: f.frameNumber,
          outputDir: options.outputDir,
          baseName: options.baseName,
          format: options.format,
          quality: options.quality,
        },
        jobId
      );
      outputPaths.push(res.outputPath);
    }

    onProgress({
      jobId,
      type: 'batch-frames',
      percent: 100,
      message: `${outputPaths.length}장 추출 완료`,
      currentItem: frames.length,
      totalItems: frames.length,
    });

    return { outputPaths, outputDir };
  } catch (err) {
    if (err instanceof Error && err.message === 'CANCELLED') {
      return { outputPaths, outputDir, cancelled: true };
    }
    throw err;
  } finally {
    activeJobs.delete(jobId);
  }
}

export async function intervalExtractFrames(
  options: IntervalExtractOptions,
  onProgress: ProgressCallback
): Promise<ExportResult> {
  const { jobId, startTime, endTime, mode, step, fps } = options;
  const safeFps = fps > 0 ? fps : 30;
  const safeStep = Math.max(0.05, step);
  const lastFrame = (await probeVideo(options.videoPath)).totalFrames - 1;
  const frames: Array<{ frameNumber: number; timestamp: number }> = [];

  if (mode === 'seconds') {
    for (let t = startTime; t <= endTime + 0.0001; t += safeStep) {
      const frameNumber = Math.min(lastFrame, Math.round(t * safeFps));
      frames.push({ frameNumber, timestamp: frameNumber / safeFps });
      if (frames.length >= 2000) break;
    }
  } else {
    const startFrame = Math.round(startTime * safeFps);
    const endFrame = Math.min(lastFrame, Math.round(endTime * safeFps));
    const frameStep = Math.max(1, Math.round(safeStep));
    for (let f = startFrame; f <= endFrame; f += frameStep) {
      frames.push({
        frameNumber: f,
        timestamp: f / safeFps,
      });
      if (frames.length >= 2000) break;
    }
  }

  return batchExtractFrames(
    {
      jobId,
      videoPath: options.videoPath,
      frames,
      outputDir: options.outputDir,
      baseName: options.baseName,
      format: options.format,
      quality: options.quality,
    },
    (ev) => onProgress({ ...ev, type: 'interval-frames' })
  );
}

async function cutSingleSegment(
  videoPath: string,
  startTime: number,
  endTime: number,
  mode: 'lossless' | 'accurate',
  includeAudio: boolean,
  outputPath: string,
  jobId: string,
  onRatio: (ratio: number) => void
): Promise<void> {
  const duration = Math.max(0.01, endTime - startTime);
  const args: string[] = ['-y', '-hide_banner'];

  if (mode === 'lossless') {
    args.push('-ss', Math.max(0, startTime).toFixed(6));
    args.push('-i', videoPath);
    args.push('-t', duration.toFixed(6));
    args.push('-map', '0:v:0');
    if (includeAudio) {
      args.push('-map', '0:a?');
    } else {
      args.push('-an');
    }
    args.push('-c', 'copy', '-avoid_negative_ts', 'make_zero', outputPath);
  } else {
    const fastSeek = Math.max(0, startTime - 2.0);
    const accurateDelta = Math.max(0, startTime - fastSeek);
    if (fastSeek > 0) {
      args.push('-ss', fastSeek.toFixed(6));
    }
    args.push('-i', videoPath);
    if (accurateDelta > 0) {
      args.push('-ss', accurateDelta.toFixed(6));
    }
    args.push('-t', duration.toFixed(6));
    args.push('-map', '0:v:0');
    if (includeAudio) {
      args.push('-map', '0:a?');
    } else {
      args.push('-an');
    }
    args.push(
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-crf',
      '17',
      '-pix_fmt',
      'yuv420p'
    );
    if (includeAudio) {
      args.push('-c:a', 'aac', '-b:a', '192k');
    }
    args.push('-movflags', '+faststart', outputPath);
  }

  await runCommandBuffer('ffmpeg', args, jobId, (line) => {
    const t = parseFfmpegTime(line);
    if (t !== null && duration > 0) {
      onRatio(Math.max(0, Math.min(1, t / duration)));
    }
  });
}

export async function exportTrimSegments(
  options: TrimExportOptions,
  onProgress: ProgressCallback
): Promise<ExportResult> {
  const { jobId, videoPath, segments, mode, merge, includeAudio, outputDir, baseName } = options;
  if (segments.length === 0) {
    throw new Error('내보낼 구간이 없습니다.');
  }

  activeJobs.set(jobId, { cancelled: false });
  fs.mkdirSync(outputDir, { recursive: true });

  const sourceExt = path.extname(videoPath).toLowerCase() || '.mp4';
  const outExt = mode === 'accurate' ? '.mp4' : sourceExt;
  const safeBase = sanitizeFileSegment(baseName);
  const outputPaths: string[] = [];
  let tmpDir: string | null = null;

  try {
    if (merge && segments.length > 1) {
      tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'framecut-merge-'));
      const partFiles: string[] = [];

      for (let i = 0; i < segments.length; i++) {
        if (activeJobs.get(jobId)?.cancelled) {
          return { outputPaths, outputDir, cancelled: true };
        }
        const seg = segments[i];
        const partPath = path.join(tmpDir, `part_${String(i).padStart(3, '0')}${outExt}`);
        partFiles.push(partPath);

        await cutSingleSegment(
          videoPath,
          seg.startTime,
          seg.endTime,
          mode,
          includeAudio,
          partPath,
          jobId,
          (ratio) => {
            const overall = ((i + ratio) / (segments.length + 0.3)) * 100;
            onProgress({
              jobId,
              type: 'trim',
              percent: Math.min(95, Math.round(overall)),
              message: `구간 ${i + 1}/${segments.length} 처리 중 (${seg.label})`,
              currentItem: i + 1,
              totalItems: segments.length,
            });
          }
        );
      }

      onProgress({
        jobId,
        type: 'trim',
        percent: 96,
        message: '선택된 구간들을 하나로 병합하는 중...',
      });

      const listFile = path.join(tmpDir, 'concat.txt');
      const listContent = partFiles
        .map((p) => `file '${p.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`)
        .join('\n');
      fs.writeFileSync(listFile, listContent, 'utf8');

      const mergedName = `${safeBase}_merged_${segments.length}clips${outExt}`;
      const mergedPath = getUniqueFilePath(outputDir, mergedName);

      await runCommandBuffer(
        'ffmpeg',
        ['-y', '-hide_banner', '-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', mergedPath],
        jobId
      );
      outputPaths.push(mergedPath);
    } else {
      for (let i = 0; i < segments.length; i++) {
        if (activeJobs.get(jobId)?.cancelled) {
          return { outputPaths, outputDir, cancelled: true };
        }
        const seg = segments[i];
        const startTc = formatTimecodeForFile(seg.startTime);
        const endTc = formatTimecodeForFile(seg.endTime);
        const clipName =
          segments.length > 1
            ? `${safeBase}_clip${String(i + 1).padStart(2, '0')}_${startTc}-${endTc}${outExt}`
            : `${safeBase}_cut_${startTc}-${endTc}${outExt}`;
        const outPath = getUniqueFilePath(outputDir, clipName);

        await cutSingleSegment(
          videoPath,
          seg.startTime,
          seg.endTime,
          mode,
          includeAudio,
          outPath,
          jobId,
          (ratio) => {
            const overall = ((i + ratio) / segments.length) * 100;
            onProgress({
              jobId,
              type: 'trim',
              percent: Math.min(99, Math.round(overall)),
              message: `클립 ${i + 1}/${segments.length} 내보내는 중 (${seg.label})`,
              currentItem: i + 1,
              totalItems: segments.length,
            });
          }
        );
        outputPaths.push(outPath);
      }
    }

    onProgress({
      jobId,
      type: 'trim',
      percent: 100,
      message: `${outputPaths.length}개 파일 저장 완료`,
    });

    return { outputPaths, outputDir };
  } catch (err) {
    if (err instanceof Error && err.message === 'CANCELLED') {
      return { outputPaths, outputDir, cancelled: true };
    }
    throw err;
  } finally {
    activeJobs.delete(jobId);
    if (tmpDir) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }
}

export async function createPreviewProxy(
  jobId: string,
  videoPath: string,
  duration: number,
  onProgress: ProgressCallback
): Promise<string> {
  activeJobs.set(jobId, { cancelled: false });
  const proxyDir = path.join(os.tmpdir(), 'framecut-proxies');
  fs.mkdirSync(proxyDir, { recursive: true });

  const stat = fs.statSync(videoPath);
  const hash = crypto
    .createHash('md5')
    .update(`${videoPath}:${stat.size}:${stat.mtimeMs}`)
    .digest('hex')
    .slice(0, 12);
  const proxyPath = path.join(proxyDir, `proxy_${hash}.mp4`);

  if (fs.existsSync(proxyPath) && fs.statSync(proxyPath).size > 0) {
    activeJobs.delete(jobId);
    return proxyPath;
  }

  const args = [
    '-y',
    '-hide_banner',
    '-i',
    videoPath,
    '-vf',
    'scale=min(1280\\,iw):-2',
    '-c:v',
    'libx264',
    '-preset',
    'ultrafast',
    '-crf',
    '24',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '128k',
    '-movflags',
    '+faststart',
    proxyPath,
  ];

  try {
    await runCommandBuffer('ffmpeg', args, jobId, (line) => {
      const t = parseFfmpegTime(line);
      if (t !== null && duration > 0) {
        onProgress({
          jobId,
          type: 'proxy',
          percent: Math.min(99, Math.round((t / duration) * 100)),
          message: '브라우저 호환 프리뷰 프록시 생성 중...',
        });
      }
    });
    onProgress({
      jobId,
      type: 'proxy',
      percent: 100,
      message: '프리뷰 프록시 준비 완료',
    });
    return proxyPath;
  } finally {
    activeJobs.delete(jobId);
  }
}

export function cancelJob(jobId: string): void {
  const entry = activeJobs.get(jobId);
  if (entry) {
    entry.cancelled = true;
    if (entry.proc) {
      try {
        entry.proc.kill();
      } catch {
        // ignore
      }
    }
  }
}
