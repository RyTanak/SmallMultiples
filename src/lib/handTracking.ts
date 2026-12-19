export type HandTrackingStatus =
  | "loading"
  | "tracking"
  | "no-hand"
  | "denied"
  | "error";

export type Handedness = "left" | "right";

export type HandTrackingCallbacks = {
  onStatus: (status: HandTrackingStatus, message: string) => void;
  onCursor: (hand: Handedness, point: { x: number; y: number } | null) => void;
  onPinch: (hand: Handedness, point: { x: number; y: number }) => void;
};

type Tracker = {
  start: () => Promise<void>;
  stop: () => void;
};

type OpenCvRuntime = {
  Mat: new (...args: any[]) => any;
  Size: new (width: number, height: number) => any;
  resize: (src: any, dst: any, size: any) => void;
  flip: (src: any, dst: any, flipCode: number) => void;
  cvtColor: (src: any, dst: any, code: number) => void;
  imread: (source: HTMLCanvasElement) => any;
  imshow: (source: HTMLCanvasElement, mat: any) => void;
  COLOR_RGBA2RGB: number;
};

type OpenCvModule = Partial<OpenCvRuntime> & {
  onRuntimeInitialized?: () => void;
  then?: (ready: (runtime: OpenCvModule) => void, failed: (error: unknown) => void) => unknown;
};

// Older Emscripten modules are self-resolving thenables. Never resolve a native
// Promise with the module itself: assimilation can loop forever and freeze the UI.
type OpenCvHandle = { runtime: OpenCvRuntime };

type HandLandmarkerModule = {
  FilesetResolver: { forVisionTasks: (url: string) => Promise<any> };
  HandLandmarker: {
    createFromOptions: (resolver: any, options: any) => Promise<any>;
    createFromModelPath?: (resolver: any, path: string) => Promise<any>;
    createFromModelBuffer?: (resolver: any, buffer: Uint8Array) => Promise<any>;
  };
};

const OPENCV_URLS = [
  "https://docs.opencv.org/4.x/opencv.js",
  "https://cdn.jsdelivr.net/npm/opencv.js@1.2.1/opencv.js",
];
const MEDIAPIPE_WASM_URLS = [
  "https://storage.googleapis.com/mediapipe-assets/wasm",
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/wasm",
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22/wasm",
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm",
];
const MEDIAPIPE_MODULE_URLS = [
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21/vision_bundle.mjs",
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22/vision_bundle.mjs",
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/vision_bundle.mjs",
];
const MODEL_URLS = [
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float32/1/hand_landmarker.task",
];
const OPENCV_TIMEOUT_MS = 15000;
const MODEL_OPERATION_TIMEOUT_MS = 30000;
let openCvPromise: Promise<OpenCvHandle> | null = null;
let mediaPipePromise: Promise<HandLandmarkerModule> | null = null;

function withTimeout<T>(promise: Promise<T>, message: string, timeoutMs = MODEL_OPERATION_TIMEOUT_MS): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timeout = window.setTimeout(() => reject(new Error(message)), timeoutMs);
    promise.then(
      (value) => {
        window.clearTimeout(timeout);
        resolve(value);
      },
      (error) => {
        window.clearTimeout(timeout);
        reject(error);
      },
    );
  });
}

function loadOpenCv(): Promise<OpenCvHandle> {
  if (typeof window === "undefined") return Promise.reject(new Error("Browser only"));
  if (openCvPromise) return openCvPromise;
  const getModule = () => (window as Window & { cv?: OpenCvModule }).cv;
  const loadAttempt = (url: string, existing?: OpenCvModule) => new Promise<OpenCvHandle>((resolve, reject) => {
    let settled = false;
    let script: HTMLScriptElement | null = null;
    let scriptLoaded = false;
    const modules = new Set<OpenCvModule>();
    const restoreCallbacks: (() => void)[] = [];
    const finish = (result: OpenCvRuntime | Error) => {
      if (settled) return;
      settled = true;
      window.clearInterval(pollTimer);
      window.clearTimeout(timeoutTimer);
      restoreCallbacks.forEach((restore) => restore());
      if (script) {
        script.onload = null;
        script.onerror = null;
        if (result instanceof Error) script.remove();
      }
      if (result instanceof Error) reject(result);
      else resolve({ runtime: result });
    };
    const fail = (error: unknown) => finish(error instanceof Error ? error : new Error(String(error)));
    const observe = (runtime?: OpenCvModule) => {
      if (settled || !runtime) return;
      if (
        typeof runtime.Mat === "function" && typeof runtime.imread === "function" &&
        typeof runtime.flip === "function" && typeof runtime.cvtColor === "function" &&
        typeof runtime.imshow === "function" && typeof runtime.COLOR_RGBA2RGB === "number"
      ) {
        finish(runtime as OpenCvRuntime);
        return;
      }
      if (modules.has(runtime)) return;
      modules.add(runtime);
      if (typeof runtime.then === "function") {
        // Subscribe directly; Promise.resolve/await would assimilate legacy modules.
        runtime.then(observe, fail);
      } else {
        const previous = runtime.onRuntimeInitialized;
        const initialized = () => {
          try { previous?.call(runtime); } finally { observe(runtime); }
        };
        runtime.onRuntimeInitialized = initialized;
        restoreCallbacks.push(() => {
          if (runtime.onRuntimeInitialized === initialized) runtime.onRuntimeInitialized = previous;
        });
      }
    };
    const poll = () => {
      try {
        if (scriptLoaded) observe(getModule());
        modules.forEach(observe);
      } catch (error) { fail(error); }
    };
    const pollTimer = window.setInterval(poll, 100);
    const timeoutTimer = window.setTimeout(
      () => fail(new Error(`OpenCV.js timed out while initializing from ${url}.`)),
      OPENCV_TIMEOUT_MS,
    );
    try {
      if (existing) {
        scriptLoaded = true;
        observe(existing);
      } else {
        script = document.createElement("script");
        script.src = url;
        script.async = true;
        script.dataset.openCv = "true";
        script.onload = () => { scriptLoaded = true; poll(); };
        script.onerror = () => fail(new Error(`OpenCV.js failed to load from ${url}.`));
        document.head.appendChild(script);
      }
    } catch (error) { fail(error); }
  });
  openCvPromise = (async () => {
    let lastError: unknown;
    for (const [index, url] of OPENCV_URLS.entries()) {
      try {
        return await loadAttempt(url, index === 0 ? getModule() : undefined);
      } catch (error) { lastError = error; }
    }
    throw lastError;
  })().catch((error) => {
    openCvPromise = null;
    throw error;
  });
  return openCvPromise;
}
async function loadMediaPipe(): Promise<HandLandmarkerModule> {
  if (!mediaPipePromise) {
    mediaPipePromise = (async () => {
      let lastError: unknown;
      for (const url of MEDIAPIPE_MODULE_URLS) {
        try {
          return (await import(/* @vite-ignore */ url)) as HandLandmarkerModule;
        } catch (error) {
          lastError = error;
        }
      }
      throw lastError instanceof Error ? lastError : new Error("MediaPipe bundle failed to load.");
    })();
  }
  return mediaPipePromise;
}
async function fetchModel(url: string): Promise<Uint8Array> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), MODEL_OPERATION_TIMEOUT_MS);
  try {
    const response = await fetch(url, { mode: "cors", cache: "force-cache", signal: controller.signal });
    if (!response.ok) throw new Error(`Hand model request failed (${response.status} ${response.statusText}).`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.byteLength < 100000) throw new Error("Hand model response was unexpectedly small.");
    return bytes;
  } finally {
    window.clearTimeout(timeout);
  }
}

function describeError(error: unknown): string {
  if (error instanceof Error) return `${error.name}: ${error.message}`;
  if (typeof error === "string") return error;
  if (error && typeof error === "object") {
    const event = error as { type?: string; target?: { src?: string; url?: string } };
    const target = event.target?.src ?? event.target?.url;
    if (event.type || target) {
      return `Browser ${event.type ?? "loading"} event${target ? ` (${target})` : ""}.`;
    }
  }
  try { return JSON.stringify(error); } catch { return "Unknown MediaPipe initialization error."; }
}
export function createHandTracker(
  video: HTMLVideoElement,
  processingCanvas: HTMLCanvasElement,
  board: HTMLElement,
  callbacks: HandTrackingCallbacks,
): Tracker {
  let stream: MediaStream | null = null;
  let animationFrame: number | null = null;
  let stopped = true;
  let session = 0;
  let detecting = false;
  let lastDetectionAt = Number.NEGATIVE_INFINITY;
  const DETECTION_INTERVAL_MS = 50;
  let landmarker: any = null;
  let cv: OpenCvRuntime | null = null;
  const handStates: Record<Handedness, {
    lastPinchAt: number;
    pinchFrames: number;
    pinchHeld: boolean;
    releaseFrames: number;
    smoothedPoint: { x: number; y: number } | null;
  }> = {
    left: { lastPinchAt: 0, pinchFrames: 0, pinchHeld: false, releaseFrames: 0, smoothedPoint: null },
    right: { lastPinchAt: 0, pinchFrames: 0, pinchHeld: false, releaseFrames: 0, smoothedPoint: null },
  };
  const context = processingCanvas.getContext("2d", { willReadFrequently: true });

  const stop = () => {
    session += 1;
    stopped = true;
    if (animationFrame !== null) cancelAnimationFrame(animationFrame);
    animationFrame = null;
    stream?.getTracks().forEach((track) => track.stop());
    stream = null;
    video.srcObject = null;
    landmarker?.close();
    landmarker = null;
    cv = null;
    lastDetectionAt = Number.NEGATIVE_INFINITY;
    callbacks.onCursor("left", null);
    callbacks.onCursor("right", null);
    for (const state of Object.values(handStates)) {
      state.lastPinchAt = 0;
      state.pinchFrames = 0;
      state.pinchHeld = false;
      state.releaseFrames = 0;
      state.smoothedPoint = null;
    }
  };

  const getPoint = (x: number, y: number) => {
    const rect = board.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(rect.width, x * rect.width)),
      y: Math.max(0, Math.min(rect.height, y * rect.height)),
    };
  };

  const detect = (time: number) => {
    if (stopped || !landmarker || !context) return;
    if (detecting || video.readyState < 2 || time - lastDetectionAt < DETECTION_INTERVAL_MS) {
      animationFrame = requestAnimationFrame(detect);
      return;
    }
    lastDetectionAt = time;
    detecting = true;
    try {
      const width = 480;
      const height = Math.max(270, Math.round((video.videoHeight / video.videoWidth) * width) || 360);
      if (processingCanvas.width !== width || processingCanvas.height !== height) {
        processingCanvas.width = width;
        processingCanvas.height = height;
      }
      if (cv) {
        context.drawImage(video, 0, 0, width, height);
        const source = cv.imread(processingCanvas);
        const flipped = new cv.Mat();
        const rgb = new cv.Mat();
        cv.flip(source, flipped, 1);
        cv.cvtColor(flipped, rgb, cv.COLOR_RGBA2RGB);
        cv.imshow(processingCanvas, rgb);
        source.delete();
        flipped.delete();
        rgb.delete();
      } else {
        // Match cv.flip(..., 1) so enabling OpenCV never reverses the hand cursor.
        context.save();
        context.translate(width, 0);
        context.scale(-1, 1);
        context.drawImage(video, 0, 0, width, height);
        context.restore();
      }
      const result = landmarker.detectForVideo(processingCanvas, time);
      const detectedHands = result.landmarks ?? [];
      const activeHands = new Set<Handedness>();
      const now = performance.now();
      for (let index = 0; index < detectedHands.length; index += 1) {
        const detectedLabel = result.handednesses?.[index]?.[0]?.categoryName?.toLowerCase();
        if (detectedLabel !== "left" && detectedLabel !== "right") continue;
        // The video is mirrored before detection, so convert MediaPipe labels to the user's perspective.
        const hand: Handedness = detectedLabel === "left" ? "right" : "left";
        const state = handStates[hand];
        const landmark = detectedHands[index]?.[8];
        const thumb = detectedHands[index]?.[4];
        const wrist = detectedHands[index]?.[0];
        if (!landmark || !thumb || !wrist) continue;
        activeHands.add(hand);
        const rawPoint = getPoint(landmark.x, landmark.y);
        state.smoothedPoint = state.smoothedPoint
          ? {
              x: state.smoothedPoint.x + (rawPoint.x - state.smoothedPoint.x) * 0.28,
              y: state.smoothedPoint.y + (rawPoint.y - state.smoothedPoint.y) * 0.28,
            }
          : rawPoint;
        const point = state.smoothedPoint;
        callbacks.onCursor(hand, point);
        const pinchDistance = Math.hypot(landmark.x - thumb.x, landmark.y - thumb.y, landmark.z - thumb.z);
        const pinched = pinchDistance < 0.12;
        const fingerTips = [8, 12, 16, 20];
        const fingerPips = [6, 10, 14, 18];
        const foldedFingerCount = fingerTips.reduce(
          (count, tipIndex, fingerIndex) => {
            const tip = detectedHands[index]?.[tipIndex];
            const pip = detectedHands[index]?.[fingerPips[fingerIndex]];
            if (!tip || !pip) return count;
            const tipDistance = Math.hypot(tip.x - wrist.x, tip.y - wrist.y, tip.z - wrist.z);
            const pipDistance = Math.hypot(pip.x - wrist.x, pip.y - wrist.y, pip.z - wrist.z);
            return count + (tipDistance < pipDistance ? 1 : 0);
          },
          0,
        );
        const fist = foldedFingerCount >= 3;
        const activatingGesture = pinched || fist;
        if (activatingGesture) state.pinchFrames += 1;
        else {
          state.pinchFrames = 0;
          state.pinchHeld = false;
        }
        if (now - state.lastPinchAt > 650 && state.pinchFrames >= 2 && !state.pinchHeld) {
          state.lastPinchAt = now;
          callbacks.onPinch(hand, point);
          state.pinchHeld = true;
        }
      }
      for (const hand of ["left", "right"] as const) {
        if (activeHands.has(hand)) continue;
        const state = handStates[hand];
        state.pinchFrames = 0;
        state.pinchHeld = false;
        state.releaseFrames = 0;
        state.smoothedPoint = null;
      }
      for (const hand of ["left", "right"] as const) {
        if (!activeHands.has(hand)) callbacks.onCursor(hand, null);
      }
      callbacks.onStatus(
        activeHands.size ? "tracking" : "no-hand",
        activeHands.size ? `${activeHands.size} hand${activeHands.size === 1 ? "" : "s"} detected.` : "No hands detected.",
      );
    } catch (error) {
      callbacks.onStatus("error", error instanceof Error ? error.message : "Hand tracking failed.");
    } finally {
      detecting = false;
      animationFrame = requestAnimationFrame(detect);
    }
  };

  const start = async () => {
    stop();
    const currentSession = session;
    const isCurrent = () => !stopped && session === currentSession;
    stopped = false;
    callbacks.onStatus("loading", "Loading camera and hand tracking.");
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Camera access is unavailable in this browser or context.");
      }
      const cameraStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      if (!isCurrent()) {
        cameraStream.getTracks().forEach((track) => track.stop());
        return;
      }
      stream = cameraStream;
      video.srcObject = stream;
      await video.play();
      if (!isCurrent()) return;

      callbacks.onStatus("loading", "Loading MediaPipe hand tracking.");
      const { FilesetResolver, HandLandmarker } = await loadMediaPipe();
      if (!isCurrent()) return;
      let resolver: any = null;
      let lastWasmError: unknown;
      for (const wasmUrl of MEDIAPIPE_WASM_URLS) {
        try {
          resolver = await FilesetResolver.forVisionTasks(wasmUrl);
          if (!isCurrent()) return;
          break;
        } catch (error) {
          if (!isCurrent()) return;
          lastWasmError = error;
        }
      }
      if (!resolver) {
        throw lastWasmError instanceof Error ? lastWasmError : new Error("MediaPipe WASM failed to load.");
      }
      const options = {
        runningMode: "VIDEO",
        numHands: 2,
        minHandDetectionConfidence: 0.55,
        minHandPresenceConfidence: 0.55,
        minTrackingConfidence: 0.5,
      };
      callbacks.onStatus("loading", "Downloading the hand model.");
      let lastModelError: unknown;
      for (const modelAssetPath of MODEL_URLS) {
        let modelBuffer: Uint8Array | null = null;
        try {
          modelBuffer = await fetchModel(modelAssetPath);
        } catch (error) {
          lastModelError = error;
        }
        const modelSources = [
          { modelAssetPath },
          ...(modelBuffer ? [{ modelAssetBuffer: modelBuffer }] : []),
        ];
        for (const modelSource of modelSources) {
          try {
            const createFromModelPath = HandLandmarker.createFromModelPath;
            const createFromModelBuffer = HandLandmarker.createFromModelBuffer;
            let candidate = null;
            if ("modelAssetBuffer" in modelSource && modelSource.modelAssetBuffer && createFromModelBuffer) {
              candidate = await withTimeout(
                createFromModelBuffer(resolver, modelSource.modelAssetBuffer),
                "Timed out while initializing the hand model.",
              );
            } else if ("modelAssetPath" in modelSource && modelSource.modelAssetPath && createFromModelPath) {
              candidate = await withTimeout(
                createFromModelPath(resolver, modelSource.modelAssetPath),
                "Timed out while initializing the hand model.",
              );
            }
            if (candidate) {
              await withTimeout(candidate.setOptions(options), "Timed out while configuring the hand model.");
              if (!isCurrent()) {
                candidate.close();
                return;
              }
              landmarker = candidate;
              break;
            }
          } catch (error) {
            lastModelError = error;
          }
        }
        if (landmarker) break;
        for (const modelSource of modelSources) {
          for (const delegate of ["GPU", "CPU"]) {
            try {
              const baseOptions = { ...modelSource, delegate };
              const candidate = await withTimeout(
                HandLandmarker.createFromOptions(resolver, {
                  ...options,
                  baseOptions,
                }),
                "Timed out while initializing the hand model.",
              );
              if (!isCurrent()) {
                candidate.close();
                return;
              }
              landmarker = candidate;
              break;
            } catch (error) {
              lastModelError = error;
            }
          }
          if (landmarker) break;
        }
        if (landmarker) break;
      }
      if (!landmarker) {
        throw new Error(`MediaPipe hand model failed to initialize: ${describeError(lastModelError)}`);
      }
      animationFrame = requestAnimationFrame(detect);
    } catch (error) {
      if (!isCurrent()) return;
      stop();
      const status = error instanceof DOMException && error.name === "NotAllowedError" ? "denied" : "error";
      const message =
        status === "denied"
          ? "Camera permission was denied."
          : error instanceof Error
            ? error.message
            : "Camera or hand tracking failed.";
      callbacks.onStatus(status, message);
      throw error;
    }
  };

  return { start, stop };
}












