// Optional on-device pose estimation (beta). Loads TensorFlow.js + MoveNet from a public CDN on demand.
// No video leaves the device; only the model files are downloaded.
import { analyzeFrames } from './poseMath.js';

const SCRIPTS = [
  'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs-core@4.22.0/dist/tf-core.min.js',
  'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs-converter@4.22.0/dist/tf-converter.min.js',
  'https://cdn.jsdelivr.net/npm/@tensorflow/tfjs-backend-webgl@4.22.0/dist/tf-backend-webgl.min.js',
  'https://cdn.jsdelivr.net/npm/@tensorflow-models/pose-detection@2.1.3/dist/pose-detection.min.js',
];

let detectorPromise;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const s = document.createElement('script');
    s.src = src;
    s.crossOrigin = 'anonymous';
    s.onload = resolve;
    s.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(s);
  });
}

export function getDetector(onStatus = () => {}) {
  if (!detectorPromise) {
    detectorPromise = (async () => {
      onStatus('Downloading pose model (~5 MB, first time only)…');
      for (const src of SCRIPTS) await loadScript(src);
      const tf = window.tf;
      try { await tf.setBackend('webgl'); } catch { /* fall back to default */ }
      await tf.ready();
      const pd = window.poseDetection;
      onStatus('Starting model…');
      return pd.createDetector(pd.SupportedModels.MoveNet, { modelType: pd.movenet.modelType.SINGLEPOSE_LIGHTNING });
    })().catch((e) => {
      detectorPromise = null;
      throw e;
    });
  }
  return detectorPromise;
}

function seek(video, t) {
  return new Promise((resolve) => {
    const done = () => { video.removeEventListener('seeked', done); resolve(); };
    video.addEventListener('seeked', done);
    video.currentTime = t;
  });
}

async function ensureDuration(video) {
  if (!video.readyState) await new Promise((r) => video.addEventListener('loadedmetadata', r, { once: true }));
  if (!Number.isFinite(video.duration)) {
    // MediaRecorder WebM files often report Infinity until seeked to the end
    await seek(video, 1e7);
    await seek(video, 0);
  }
  return video.duration;
}

/**
 * Analyze a video blob. Samples up to ~120 frames over the first 30 s.
 */
export async function analyzeVideo(blob, move, { onStatus = () => {}, onProgress = () => {} } = {}) {
  const detector = await getDetector(onStatus);
  const url = URL.createObjectURL(blob);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = url;
  try {
    const duration = Math.min(30, await ensureDuration(video));
    if (!duration || !Number.isFinite(duration)) throw new Error('Could not read video duration');
    const step = Math.max(0.1, duration / 120);
    const frames = [];
    onStatus('Analyzing frames…');
    for (let t = 0; t < duration; t += step) {
      await seek(video, t);
      const poses = await detector.estimatePoses(video, { flipHorizontal: false });
      if (poses[0]) frames.push({ t, pose: poses[0] });
      onProgress(t / duration);
    }
    const res = analyzeFrames(move, frames);
    res.videoSize = { w: video.videoWidth, h: video.videoHeight };
    res.analyzedAt = Date.now();
    return res;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export const SKELETON = [
  ['left_shoulder', 'right_shoulder'], ['left_shoulder', 'left_elbow'], ['left_elbow', 'left_wrist'],
  ['right_shoulder', 'right_elbow'], ['right_elbow', 'right_wrist'], ['left_shoulder', 'left_hip'],
  ['right_shoulder', 'right_hip'], ['left_hip', 'right_hip'], ['left_hip', 'left_knee'], ['left_knee', 'left_ankle'],
  ['right_hip', 'right_knee'], ['right_knee', 'right_ankle'],
];
