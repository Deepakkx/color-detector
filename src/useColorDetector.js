import { useEffect, useRef, useState } from 'react';
import { colorDistance } from './colorUtils.js';

/*
 * "Is something ~15 cm from the camera?"
 * A laptop webcam has no depth sensor, so we use visual heuristics instead:
 *
 *  1. An object held close to the lens fills most of the frame, so one color
 *     DOMINATES the centre of the image (centerShare).
 *  2. It also spreads well beyond the centre into the rest of the frame
 *     (frameCoverage).
 *  3. A close object is usually defocused/smooth, so the frame has little
 *     fine detail (low edge energy). A room in the background is busy.
 *  4. The reading must stay STABLE for a few frames before we accept it,
 *     so passing motion doesn't trigger a reveal.
 *
 * All thresholds are tunable through the options object.
 */

const SAMPLE_W = 80;
const SAMPLE_H = 60;

const DEFAULTS = {
  intervalMs: 120,        // how often we analyse a frame
  minCenterShare: 0.5,    // dominant color must cover ≥ 50% of the centre zone
  minFrameCoverage: 0.35, // …and ≥ 35% of the whole frame
  maxEdgeEnergy: 18,      // average neighbour difference (smoothness)
  minBrightness: 18,      // ignore almost-black frames (lens covered)
  stableFrames: 4,        // consecutive matching frames needed
  stableTolerance: 28,    // RGB distance allowed between those frames
  changeThreshold: 35,    // new color must differ this much from current to reveal
};

export function useColorDetector(enabled, options = {}) {
  const opts = { ...DEFAULTS, ...options };
  const videoRef = useRef(null);
  const [status, setStatus] = useState('idle'); // idle | requesting | ready | denied | error
  const [error, setError] = useState('');
  const [color, setColor] = useState(null); // { r, g, b, id }
  const [debug, setDebug] = useState(null);

  const historyRef = useRef([]);
  const currentRef = useRef(null);

  // 1. Camera
  useEffect(() => {
    if (!enabled) return undefined;
    let stream;
    let cancelled = false;

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('error');
        setError('Camera API not available. Use a modern browser on https:// or localhost.');
        return;
      }
      setStatus('requesting');
      try {
        stream = new URLSearchParams(location.search).has('demo')
          ? demoStream()
          : await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
          audio: false,
        });
        if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
        const v = videoRef.current;
        v.srcObject = stream;
        await v.play();
        setStatus('ready');
      } catch (e) {
        const denied = e?.name === 'NotAllowedError' || e?.name === 'SecurityError';
        setStatus(denied ? 'denied' : 'error');
        setError(denied ? 'Camera permission was denied.' : `Could not start camera: ${e?.message || e}`);
      }
    }
    start();
    return () => {
      cancelled = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [enabled]);

  // 2. Analysis loop
  useEffect(() => {
    if (status !== 'ready') return undefined;
    const canvas = document.createElement('canvas');
    canvas.width = SAMPLE_W;
    canvas.height = SAMPLE_H;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });

    const tick = () => {
      const v = videoRef.current;
      if (!v || v.readyState < 2) return;
      ctx.drawImage(v, 0, 0, SAMPLE_W, SAMPLE_H);
      const { data } = ctx.getImageData(0, 0, SAMPLE_W, SAMPLE_H);
      const result = analyse(data, opts);
      setDebug(result);

      const hist = historyRef.current;
      if (!result.isClose) { hist.length = 0; return; }

      hist.push(result.color);
      if (hist.length > opts.stableFrames) hist.shift();
      if (hist.length < opts.stableFrames) return;

      const first = hist[0];
      if (!hist.every((c) => colorDistance(c, first) < opts.stableTolerance)) return;

      // Average the stable frames for a smooth, noise-free reading.
      const avg = hist.reduce((a, c) => ({ r: a.r + c.r, g: a.g + c.g, b: a.b + c.b }), { r: 0, g: 0, b: 0 });
      const n = hist.length;
      const next = { r: Math.round(avg.r / n), g: Math.round(avg.g / n), b: Math.round(avg.b / n) };

      const cur = currentRef.current;
      if (!cur || colorDistance(cur, next) > opts.changeThreshold) {
        const c = { ...next, id: Date.now() };
        currentRef.current = c;
        setColor(c);
      }
    };

    const id = setInterval(tick, opts.intervalMs);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  return { videoRef, status, error, color, debug };
}

function analyse(data, opts) {
  const W = SAMPLE_W, H = SAMPLE_H;
  // Centre zone = middle 50% x 50%
  const cx0 = W * 0.25, cx1 = W * 0.75, cy0 = H * 0.25, cy1 = H * 0.75;

  // Histogram over 4 bits per channel (4096 buckets), centre-weighted.
  const buckets = new Map();
  let centerWeight = 0;
  let brightness = 0;
  let edge = 0;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const r = data[i], g = data[i + 1], b = data[i + 2];
      brightness += (r + g + b) / 3;

      if (x > 0) {
        const j = i - 4;
        edge += (Math.abs(r - data[j]) + Math.abs(g - data[j + 1]) + Math.abs(b - data[j + 2])) / 3;
      }

      if (x >= cx0 && x < cx1 && y >= cy0 && y < cy1) {
        // Gaussian-ish weight: pixels nearest the exact centre count most.
        const dx = (x - W / 2) / (W / 4), dy = (y - H / 2) / (H / 4);
        const w = Math.exp(-(dx * dx + dy * dy));
        const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
        let bk = buckets.get(key);
        if (!bk) { bk = { w: 0, r: 0, g: 0, b: 0 }; buckets.set(key, bk); }
        bk.w += w; bk.r += r * w; bk.g += g * w; bk.b += b * w;
        centerWeight += w;
      }
    }
  }

  brightness /= W * H;
  edge /= (W - 1) * H;

  // Merge each bucket with its neighbours so a color split across a bucket
  // boundary isn't under-counted, then pick the strongest.
  let best = null, bestW = 0;
  for (const key of buckets.keys()) {
    const r = key >> 8, g = (key >> 4) & 15, b = key & 15;
    let w = 0, sr = 0, sg = 0, sb = 0;
    for (let dr = -1; dr <= 1; dr++) for (let dg = -1; dg <= 1; dg++) for (let db = -1; db <= 1; db++) {
      const nr = r + dr, ng = g + dg, nb = b + db;
      if (nr < 0 || ng < 0 || nb < 0 || nr > 15 || ng > 15 || nb > 15) continue;
      const nk = buckets.get((nr << 8) | (ng << 4) | nb);
      if (nk) { w += nk.w; sr += nk.r; sg += nk.g; sb += nk.b; }
    }
    if (w > bestW) { bestW = w; best = { r: sr / w, g: sg / w, b: sb / w }; }
  }

  if (!best) return { isClose: false };
  const color = { r: Math.round(best.r), g: Math.round(best.g), b: Math.round(best.b) };
  const centerShare = bestW / centerWeight;

  // How much of the whole frame is close to that color?
  let match = 0;
  for (let i = 0; i < data.length; i += 4) {
    const dr = data[i] - color.r, dg = data[i + 1] - color.g, db = data[i + 2] - color.b;
    if (dr * dr + dg * dg + db * db < 45 * 45) match++;
  }
  const frameCoverage = match / (W * H);

  const isClose =
    centerShare >= opts.minCenterShare &&
    frameCoverage >= opts.minFrameCoverage &&
    edge <= opts.maxEdgeEnergy &&
    brightness >= opts.minBrightness;

  return { isClose, color, centerShare, frameCoverage, edge, brightness };
}

// ?demo in the URL: a fake camera that alternates between a busy "room" scene
// (should NOT trigger) and solid colors held "close" (should trigger).
function demoStream() {
  const c = document.createElement('canvas');
  c.width = 320; c.height = 240;
  const ctx = c.getContext('2d');
  const colors = ['#DB001A', '#1E5EFF', '#F2C200', '#1FA05A', '#8A2BE2'];
  const start = performance.now();
  const draw = () => {
    const t = (performance.now() - start) / 1000;
    const step = Math.floor(t / 2.5);
    if (step % 2 === 0) {
      for (let y = 0; y < 240; y += 8) for (let x = 0; x < 320; x += 8) {
        ctx.fillStyle = `hsl(${(x * 7 + y * 13) % 360},60%,${30 + ((x + y) % 40)}%)`;
        ctx.fillRect(x, y, 8, 8);
      }
    } else {
      ctx.fillStyle = colors[(step >> 1) % colors.length];
      ctx.fillRect(0, 0, 320, 240);
    }
    requestAnimationFrame(draw);
  };
  draw();
  return c.captureStream(30);
}
