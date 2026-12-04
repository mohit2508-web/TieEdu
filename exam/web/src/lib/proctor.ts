import { useEffect, useState } from 'react';
import { api } from './api';

/**
 * L2 proctoring on the candidate's device (TIEEDU_EXAM_PORTAL_PLAN.md §7.3).
 *
 * - Camera + microphone and an ENTIRE-screen share are turned on in the lobby
 *   and kept in this module, so they carry on into the runner (client-side
 *   navigation keeps them alive; a page reload asks for them again).
 * - The face and phone checks run ON THIS DEVICE (MediaPipe, served from our
 *   own domain). Video is never streamed; only small pictures are uploaded,
 *   straight to storage with a short-lived signed link.
 * - The microphone is only measured for sustained loud sound. Nothing is
 *   recorded or uploaded.
 * - Everything here only REPORTS. Flags are reviewed by a person; strikes
 *   are counted on the server.
 *
 * Honest limits: a determined person can fool any browser check (a second
 * device out of view, a helper behind the camera). That is why there are
 * pictures for a human reviewer, the phone side camera, and L3 for the
 * highest-stakes exams.
 */

export type Surface = 'monitor' | 'window' | 'browser' | 'unknown';
export type Report = (type: string, detail?: Record<string, unknown>) => void;
export type AiStatus = 'off' | 'loading' | 'on' | 'unavailable';

interface Slot { mediaId: string; url: string; headers: Record<string, string> }

/** Draws a video frame as a JPEG under `maxBytes` (shrinks until it fits). */
export async function frameToJpeg(video: HTMLVideoElement, maxW: number, maxBytes: number, quality = 0.8): Promise<Blob | null> {
  const w0 = video.videoWidth;
  const h0 = video.videoHeight;
  if (!w0 || !h0) return null;
  let scale = Math.min(1, maxW / w0);
  let q = quality;
  const canvas = document.createElement('canvas');
  for (let i = 0; i < 5; i++) {
    canvas.width = Math.round(w0 * scale);
    canvas.height = Math.round(h0 * scale);
    canvas.getContext('2d')!.drawImage(video, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', q));
    if (blob && blob.size <= maxBytes && blob.size >= 100) return blob;
    q = Math.max(0.4, q - 0.15);
    scale *= 0.8;
  }
  return null;
}

/** Ask for a slot, PUT the picture straight to storage, confirm. */
export async function uploadPicture(slotPath: string, body: Record<string, unknown>, donePath: (mediaId: string) => string, blob: Blob): Promise<string> {
  const slot = await api<Slot>(slotPath, { body: { ...body, bytes: blob.size, contentType: 'image/jpeg' } });
  const put = await fetch(slot.url, { method: 'PUT', headers: slot.headers, body: blob });
  if (!put.ok) throw new Error('The picture could not be uploaded. Check your internet and try again.');
  await api(donePath(slot.mediaId), { body: {} });
  return slot.mediaId;
}

function hiddenVideo(stream: MediaStream): HTMLVideoElement {
  const v = document.createElement('video');
  v.muted = true;
  v.playsInline = true;
  v.srcObject = stream;
  void v.play().catch(() => {});
  return v;
}

/** Waits (up to 3 s) for a just-started camera to show its first frame. */
function firstFrame(v: HTMLVideoElement): Promise<void> {
  if (v.readyState >= 2 && v.videoWidth) return Promise.resolve();
  return new Promise((res) => {
    const t = setTimeout(res, 3000);
    v.addEventListener('loadeddata', () => (clearTimeout(t), res()), { once: true });
  });
}

const isLive = (s: MediaStream | null, kind: 'video' | 'audio' = 'video') => !!s && s.getTracks().some((t) => t.kind === kind && t.readyState === 'live');

type Detectors = {
  face: { detectForVideo(v: HTMLVideoElement, t: number): { detections: unknown[] } };
  phone: { detectForVideo(v: HTMLVideoElement, t: number): { detections: { categories: { categoryName: string; score: number }[] }[] } };
};
let detectorsP: Promise<Detectors> | null = null;
function loadDetectors(): Promise<Detectors> {
  if (!detectorsP) {
    detectorsP = (async () => {
      const vision = await import('@mediapipe/tasks-vision');
      const files = await vision.FilesetResolver.forVisionTasks('/mediapipe/wasm');
      const face = await vision.FaceDetector.createFromOptions(files, {
        baseOptions: { modelAssetPath: '/models/blaze_face_short_range.tflite', delegate: 'CPU' },
        runningMode: 'VIDEO',
        minDetectionConfidence: 0.5,
      });
      const phone = await vision.ObjectDetector.createFromOptions(files, {
        baseOptions: { modelAssetPath: '/models/efficientdet_lite0.tflite', delegate: 'CPU' },
        runningMode: 'VIDEO',
        scoreThreshold: 0.35,
        maxResults: 3,
        categoryAllowlist: ['cell phone'],
      });
      return { face, phone } as unknown as Detectors;
    })();
    detectorsP.catch(() => {
      detectorsP = null;
    });
  }
  return detectorsP;
}

/** Timings (ms). Exported so the numbers are written down in one place. */
export const PROCTOR_TIMING = {
  faceEvery: 2000,
  phoneEvery: 4000,
  // Rolling windows, so one flickering frame neither raises nor hides a flag.
  noFace: { of: 4, need: 3 }, // no face in 3 of the last 4 checks (~8 s)
  multiFace: { of: 3, need: 2 },
  phone: { of: 3, need: 2 },
  screenEvery: 30_000,
  voiceWindow: 5000,
  voiceLoudShare: 0.6, // loud for 60% of a 5 s window (3 s of talking)
  voiceCooldown: 30_000,
  flagSnapshotGap: 9000,
};

class ProctorSession {
  attemptId = '';
  camera: MediaStream | null = null;
  screen: MediaStream | null = null;
  surface: Surface | null = null;
  ai: AiStatus = 'off';
  private camVideo: HTMLVideoElement | null = null;
  private screenVideo: HTMLVideoElement | null = null;
  private pickerUntil = 0;
  private subs = new Set<() => void>();
  private onTrackEnded: Report | null = null;
  private camWasOn = false;
  private screenWasOn = false;

  /** Reports a camera or screen share that went off since the last look. */
  checkTracks() {
    if (this.onTrackEnded) {
      if (this.camWasOn && !this.cameraOn) this.onTrackEnded('camera_off');
      if (this.screenWasOn && !this.screenOn) this.onTrackEnded('screen_share_stopped');
    }
    if (this.camWasOn !== this.cameraOn || this.screenWasOn !== this.screenOn) this.notify();
    this.camWasOn = this.cameraOn;
    this.screenWasOn = this.screenOn;
  }

  subscribe(fn: () => void) {
    this.subs.add(fn);
    return () => void this.subs.delete(fn);
  }
  private notify() {
    for (const f of this.subs) f();
  }

  /** A new attempt starts clean (pictures and streams belong to one attempt). */
  bind(attemptId: string) {
    if (this.attemptId && this.attemptId !== attemptId) this.stopAll();
    this.attemptId = attemptId;
  }

  get cameraOn() {
    return isLive(this.camera);
  }
  get micOn() {
    return isLive(this.camera, 'audio');
  }
  get screenOn() {
    return isLive(this.screen) && this.surface === 'monitor';
  }
  /** What the server checks before the start (plan §7.3). */
  clientFlags() {
    return { camera: this.cameraOn, mic: this.micOn, screenShare: isLive(this.screen) ? this.surface : null };
  }

  async startCamera() {
    this.checkTracks();
    if (this.cameraOn && this.micOn) return;
    this.camera?.getTracks().forEach((t) => t.stop());
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }, audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch (e) {
      const name = (e as DOMException)?.name;
      throw new Error(
        name === 'NotAllowedError'
          ? 'Camera or microphone permission was refused. Click the camera icon in the address bar, allow both, and try again.'
          : name === 'NotFoundError'
            ? 'No camera or microphone was found. Connect one and try again.'
            : 'The camera could not be started. Close other apps that use it (Zoom, Teams, WhatsApp) and try again.'
      );
    }
    this.camera = stream;
    this.camVideo = hiddenVideo(stream);
    for (const t of stream.getTracks()) t.addEventListener('ended', () => this.checkTracks());
    this.checkTracks();
  }

  async startScreen() {
    this.checkTracks();
    this.screen?.getTracks().forEach((t) => t.stop());
    this.screen = null;
    this.surface = null;
    this.pickerUntil = Number.POSITIVE_INFINITY; // the picker takes focus: not a strike
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: 'monitor', frameRate: 1 },
        audio: false,
        // Chrome hints: offer whole screens, hide this tab
        monitorTypeSurfaces: 'include',
        selfBrowserSurface: 'exclude',
        surfaceSwitching: 'exclude',
      } as DisplayMediaStreamOptions);
    } catch {
      throw new Error('Screen sharing was cancelled. Click the button again and choose "Entire screen".');
    } finally {
      this.pickerUntil = Date.now() + 1500;
    }
    const track = stream.getVideoTracks()[0];
    const surface = ((track.getSettings() as MediaTrackSettings & { displaySurface?: string }).displaySurface as Surface) || 'unknown';
    if (surface !== 'monitor') {
      stream.getTracks().forEach((t) => t.stop());
      this.notify();
      throw new Error('You shared a window or a tab. Share your ENTIRE screen: click the button again and choose "Entire screen".');
    }
    this.screen = stream;
    this.surface = surface;
    this.screenVideo = hiddenVideo(stream);
    track.addEventListener('ended', () => this.checkTracks());
    this.checkTracks();
  }

  /** While the screen picker is open, leaving the window is expected. */
  suppressed(type: string) {
    return Date.now() < this.pickerUntil && (type === 'focus_lost' || type === 'fullscreen_exit');
  }

  async cameraPicture(maxW = 640, maxBytes = 190_000) {
    if (!this.camVideo) return null;
    await firstFrame(this.camVideo);
    return frameToJpeg(this.camVideo, maxW, maxBytes);
  }
  async screenPicture() {
    if (!this.screenVideo) return null;
    await firstFrame(this.screenVideo);
    return frameToJpeg(this.screenVideo, 1280, 650_000, 0.6);
  }

  upload(kind: 'id_card' | 'selfie' | 'room' | 'snapshot' | 'screen', blob: Blob) {
    const a = this.attemptId;
    return uploadPicture(`/candidate/attempts/${a}/media`, { kind }, (m) => `/candidate/attempts/${a}/media/${m}/done`, blob);
  }

  /** Starts the AI checks, pictures and the voice check. Returns a stop function. */
  monitor(report: Report, snapshotSeconds: number): () => void {
    this.onTrackEnded = report;
    const timers: ReturnType<typeof setInterval>[] = [];
    let stopped = false;
    let lastSnap = 0;
    const snap = async () => {
      if (stopped || !this.cameraOn) return;
      lastSnap = Date.now();
      const b = await this.cameraPicture();
      if (b) await this.upload('snapshot', b).catch(() => {});
    };
    const flag: Report = (type, detail) => {
      report(type, detail);
      if (Date.now() - lastSnap > PROCTOR_TIMING.flagSnapshotGap) void snap();
    };

    // Regular pictures, with a little jitter so they cannot be predicted.
    const schedule = () => {
      if (stopped) return;
      const ms = snapshotSeconds * 1000 * (0.8 + Math.random() * 0.4);
      timers.push(setTimeout(async () => {
        if (Date.now() - lastSnap > 5000) await snap();
        schedule();
      }, ms) as unknown as ReturnType<typeof setInterval>);
    };
    schedule();
    void snap();
    timers.push(setInterval(async () => {
      if (!this.screenOn) return;
      const b = await this.screenPicture();
      if (b) await this.upload('screen', b).catch(() => {});
    }, PROCTOR_TIMING.screenEvery));

    // Camera or screen gone. After a reload they start "off": that is reported too.
    this.camWasOn = true;
    this.screenWasOn = true;
    this.checkTracks();
    timers.push(setInterval(() => this.checkTracks(), 1000));

    // On-device AI.
    this.ai = 'loading';
    this.notify();
    const win = { noFace: [] as boolean[], multi: [] as boolean[], phone: [] as boolean[] };
    const push = (k: keyof typeof win, v: boolean, w: { of: number; need: number }) => {
      win[k].push(v);
      if (win[k].length > w.of) win[k].shift();
      return win[k].filter(Boolean).length >= w.need;
    };
    let inNoFace = false;
    let inMulti = false;
    let inPhone = false;
    let tick = 0;
    loadDetectors()
      .then((d) => {
        if (stopped) return;
        this.ai = 'on';
        this.notify();
        timers.push(setInterval(() => {
          const v = this.camVideo;
          if (!v || !this.cameraOn || v.readyState < 2) return;
          tick++;
          try {
            const faces = d.face.detectForVideo(v, performance.now()).detections.length;
            const nf = push('noFace', faces === 0, PROCTOR_TIMING.noFace);
            if (nf && !inNoFace) flag('no_face', { checks: `${win.noFace.filter(Boolean).length}/${win.noFace.length}` });
            inNoFace = nf;
            const mf = push('multi', faces >= 2, PROCTOR_TIMING.multiFace);
            if (mf && !inMulti) flag('multiple_faces', { faces });
            inMulti = mf;
            if (tick % (PROCTOR_TIMING.phoneEvery / PROCTOR_TIMING.faceEvery) === 0) {
              const hits = d.phone.detectForVideo(v, performance.now()).detections;
              const ph = push('phone', hits.length > 0, PROCTOR_TIMING.phone);
              if (ph && !inPhone) flag('phone_detected', { score: Math.round((hits[0]?.categories[0]?.score ?? 0) * 100) / 100 });
              inPhone = ph;
            }
          } catch {
            /* a frame that fails is skipped */
          }
        }, PROCTOR_TIMING.faceEvery));
      })
      .catch(() => {
        this.ai = 'unavailable';
        this.notify();
      });

    // Voice: loudness only, never recorded.
    let audio: AudioContext | null = null;
    if (this.camera && this.micOn) {
      try {
        audio = new AudioContext();
        const src = audio.createMediaStreamSource(new MediaStream(this.camera.getAudioTracks()));
        const an = audio.createAnalyser();
        an.fftSize = 1024;
        src.connect(an);
        const buf = new Float32Array(an.fftSize);
        const frames: boolean[] = [];
        let floor = 0.01;
        let lastVoice = 0;
        timers.push(setInterval(() => {
          an.getFloatTimeDomainData(buf);
          let sum = 0;
          for (const x of buf) sum += x * x;
          const rms = Math.sqrt(sum / buf.length);
          floor = Math.min(0.05, floor * 0.995 + rms * 0.005); // slow-moving room noise level
          frames.push(rms > Math.max(0.03, floor * 3));
          const keep = PROCTOR_TIMING.voiceWindow / 200;
          if (frames.length > keep) frames.shift();
          const loud = frames.filter(Boolean).length / keep;
          if (loud >= PROCTOR_TIMING.voiceLoudShare && Date.now() - lastVoice > PROCTOR_TIMING.voiceCooldown) {
            lastVoice = Date.now();
            flag('voice', { seconds: Math.round((loud * PROCTOR_TIMING.voiceWindow) / 1000) });
          }
        }, 200));
      } catch {
        /* no audio check on this browser */
      }
    }

    return () => {
      stopped = true;
      timers.forEach((t) => clearInterval(t));
      void audio?.close().catch(() => {});
      this.onTrackEnded = null;
      this.ai = 'off';
    };
  }

  stopAll() {
    this.camera?.getTracks().forEach((t) => t.stop());
    this.screen?.getTracks().forEach((t) => t.stop());
    this.camera = null;
    this.screen = null;
    this.surface = null;
    this.camVideo = null;
    this.screenVideo = null;
    this.notify();
  }
}

export const proctor = new ProctorSession();

/** Re-renders when the camera, screen or AI state changes. */
export function useProctor() {
  const [, set] = useState(0);
  useEffect(() => proctor.subscribe(() => set((x) => x + 1)), []);
  return proctor;
}
