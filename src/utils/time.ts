export function formatTimecode(seconds: number, compact = false): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const ms = Math.floor((safe - Math.floor(safe)) * 1000);
  const p2 = (n: number) => String(n).padStart(2, '0');
  const p3 = (n: number) => String(n).padStart(3, '0');
  if (compact && h === 0) {
    return `${p2(m)}:${p2(s)}.${p3(ms)}`;
  }
  return `${p2(h)}:${p2(m)}:${p2(s)}.${p3(ms)}`;
}

export function formatDurationShort(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
  }
  if (m > 0) {
    return `${m}:${s.toFixed(2).padStart(5, '0')}`;
  }
  return `${s.toFixed(2)}s`;
}

export function parseJumpInput(
  raw: string,
  fps: number,
  duration: number
): { timestamp: number; frame: number } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Frame syntax: #120 or f120
  if (/^[#fF]\d+$/.test(trimmed)) {
    const frame = Math.max(0, Number(trimmed.slice(1)));
    const timestamp = Math.min(duration, frame / fps);
    return { timestamp, frame: Math.round(timestamp * fps) };
  }

  // Timecode syntax: HH:MM:SS.mmm or MM:SS.mmm or SS.mmm
  const parts = trimmed.split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;

  let seconds = 0;
  if (parts.length === 1) {
    seconds = parts[0];
  } else if (parts.length === 2) {
    seconds = parts[0] * 60 + parts[1];
  } else if (parts.length === 3) {
    seconds = parts[0] * 3600 + parts[1] * 60 + parts[2];
  } else {
    return null;
  }

  const clamped = Math.max(0, Math.min(duration, seconds));
  return { timestamp: clamped, frame: Math.round(clamped * fps) };
}

export function timeToFrame(time: number, fps: number, totalFrames: number): number {
  const safeFps = fps > 0 ? fps : 30;
  const maxFrame = Math.max(0, totalFrames - 1);
  return Math.max(0, Math.min(maxFrame, Math.round(time * safeFps)));
}

export function frameToTime(frame: number, fps: number, duration: number): number {
  const safeFps = fps > 0 ? fps : 30;
  return Math.max(0, Math.min(duration, frame / safeFps));
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let val = bytes;
  let i = 0;
  while (val >= 1024 && i < units.length - 1) {
    val /= 1024;
    i += 1;
  }
  return `${val.toFixed(i === 0 ? 0 : i >= 3 ? 2 : 1)} ${units[i]}`;
}
