// 저장된 프레임이 요청한 프레임과 같은지 원본 디코딩 결과와 대조한다. ffmpeg / ffprobe 필요.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { buildSync } from 'esbuild';

const W = 160;
const H = 90;
const SIZE = W * H * 3;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'framecut-test-'));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

const bundle = path.join(dir, 'service.cjs');
buildSync({ entryPoints: ['electron/ffmpegService.ts'], bundle: true, platform: 'node', format: 'cjs', outfile: bundle });
const service = createRequire(import.meta.url)(bundle);

const ffmpeg = (args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { maxBuffer: 1 << 30 });
const decode = (file) => ffmpeg(['-i', file, '-fps_mode', 'passthrough', '-s', `${W}x${H}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);

// 픽셀 차이가 가장 작은 원본 프레임 번호 (색 변환 차이는 허용)
function nearestFrame(source, image) {
  let best = { diff: Infinity, frame: -1 };
  for (let f = 0; f < source.length / SIZE; f++) {
    let diff = 0;
    for (let k = 0; k < SIZE; k += 7) diff += Math.abs(source[f * SIZE + k] - image[k]);
    if (diff < best.diff) best = { diff, frame: f };
  }
  return best.frame;
}

const CASES = [
  { name: '23.976fps mp4', rate: '24000/1001', ext: 'mp4' },
  { name: '25fps mp4', rate: '25', ext: 'mp4' },
  { name: '29.97fps mp4', rate: '30000/1001', ext: 'mp4' },
  { name: '29.97fps mkv (1ms PTS)', rate: '30000/1001', ext: 'mkv' },
  { name: '60fps mp4', rate: '60', ext: 'mp4' },
  { name: '59.94fps mkv (1ms PTS)', rate: '60000/1001', ext: 'mkv' },
  { name: '240fps mp4', rate: '240', ext: 'mp4' },
];

for (const c of CASES) {
  test(c.name, async () => {
    const video = path.join(dir, `${c.rate.replace('/', '-')}.${c.ext}`);
    ffmpeg(['-f', 'lavfi', '-i', `testsrc2=size=${W}x${H}:rate=${c.rate}`, '-frames:v', '130',
      '-c:v', 'libx264', '-crf', '10', '-g', '48', '-bf', '2', '-pix_fmt', 'yuv420p', video]);
    const source = decode(video);
    const meta = await service.probeVideo(video);
    const last = source.length / SIZE - 1;
    assert.equal(last, 129);
    const outputDir = path.join(dir, `out-${path.basename(video)}`);

    // 현재 프레임 저장: 처음부터 마지막까지 전부
    for (let n = 0; n <= last; n++) {
      const res = await service.extractSingleFrame({
        videoPath: video, timestamp: n / meta.fps, frameNumber: n, outputDir, baseName: 'f', format: 'png', quality: 100,
      });
      assert.equal(nearestFrame(source, decode(res.outputPath)), n, `저장: 프레임 ${n}`);
    }

    // 클립보드 복사, 주변 프레임 비교 바
    const copied = path.join(dir, 'copy.png');
    fs.writeFileSync(copied, await service.extractFrameBufferPng(video, 77 / meta.fps));
    assert.equal(nearestFrame(source, decode(copied)), 77, '클립보드');
    for (const center of [0, 50, last]) {
      const items = await service.getNeighborFrames(video, center, meta.fps, last + 1);
      assert.ok(items.some((i) => i.frameNumber === center));
      for (const item of items) {
        const jpg = path.join(dir, 'nb.jpg');
        fs.writeFileSync(jpg, Buffer.from(item.dataUrl.split(',')[1], 'base64'));
        assert.equal(nearestFrame(source, decode(jpg)), item.frameNumber, `주변: 프레임 ${item.frameNumber}`);
      }
    }

    // 등간격 추출: 영상 끝까지 지정해도 실패 없이, 파일 이름의 번호와 내용이 같아야 한다
    for (const [mode, step] of [['frames', 10], ['frames', 43], ['seconds', 0.13]]) {
      const res = await service.intervalExtractFrames({
        jobId: `${c.name}-${mode}-${step}`, videoPath: video, startTime: 0, endTime: meta.duration, mode, step,
        fps: meta.fps, outputDir: path.join(outputDir, `${mode}${step}`), baseName: 'i', format: 'png', quality: 100,
      }, () => {});
      assert.ok(res.outputPaths.length > 1);
      for (const file of res.outputPaths) {
        assert.equal(nearestFrame(source, decode(file)), Number(path.basename(file).match(/_f(\d+)_/)[1]), `${mode}: ${path.basename(file)}`);
      }
    }

    // 정확 모드 자르기: 시작 프레임 포함, 끝 프레임 직전까지
    const trim = await service.exportTrimSegments({
      jobId: `${c.name}-trim`, videoPath: video, mode: 'accurate', merge: false, includeAudio: false, outputDir, baseName: 't',
      segments: [{ id: 'a', label: 'a', startTime: 31 / meta.fps, endTime: 71 / meta.fps, startFrame: 31, endFrame: 71 }],
    }, () => {});
    const cut = decode(trim.outputPaths[0]);
    assert.equal(cut.length / SIZE, 40, '자르기: 프레임 수');
    assert.equal(nearestFrame(source, cut.subarray(0, SIZE)), 31, '자르기: 첫 프레임');
  });
}
