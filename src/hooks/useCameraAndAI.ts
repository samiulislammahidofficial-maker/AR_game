import { useCallback, useEffect, useRef, useState } from 'react';
import type { ImageSegmenter } from '@mediapipe/tasks-vision';
import type { AiModelStatus, CameraStatus } from '../types/game';
import {
  evaluateCrosshairCategoryMask,
  evaluateCrosshairConfidenceMask,
  resolvePersonClassIndex,
  type SegmentationHitResult,
} from '../game/segmentation';

const MEDIAPIPE_WASM_ROOT =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@latest/wasm';
const SELFIE_SEGMENTER_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter/float16/latest/selfie_segmenter.tflite';

export interface SegmentationDebugMask {
  width: number;
  height: number;
  data: Uint8Array;
  personClassIndex: number;
}

interface UseCameraAndAIOptions {
  enabled: boolean;
  simulatorMode: boolean;
  autoDetectLive: boolean;
  captureDebugMask: boolean;
}

export function useCameraAndAI({
  enabled,
  simulatorMode,
  autoDetectLive,
  captureDebugMask,
}: UseCameraAndAIOptions) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const segmenterRef = useRef<ImageSegmenter | null>(null);
  const personClassIndexRef = useRef<number>(1);
  const lastVideoTimestampRef = useRef<number>(0);
  const segmentingRef = useRef(false);

  const [aiStatus, setAiStatus] = useState<AiModelStatus>('loading');
  const [aiError, setAiError] = useState<string | null>(null);
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>('idle');
  const [personInCrosshair, setPersonInCrosshair] = useState(false);
  const [lastSegmentation, setLastSegmentation] = useState<SegmentationHitResult | null>(null);
  const [debugMask, setDebugMask] = useState<SegmentationDebugMask | null>(null);

  // Load MediaPipe Tasks Vision ImageSegmenter (selfie_segmenter) cleanly once on mount
  useEffect(() => {
    let cancelled = false;
    let instance: ImageSegmenter | null = null;

    async function loadSegmenter() {
      setAiStatus('loading');
      setAiError(null);
      try {
        const vision = await import('@mediapipe/tasks-vision');
        const filesetResolver = await vision.FilesetResolver.forVisionTasks(
          MEDIAPIPE_WASM_ROOT,
        );

        // Try GPU delegate first for fast mobile FPS, gracefully fall back to CPU delegate
        try {
          instance = await vision.ImageSegmenter.createFromOptions(filesetResolver, {
            baseOptions: {
              modelAssetPath: SELFIE_SEGMENTER_MODEL_URL,
              delegate: 'GPU',
            },
            runningMode: 'VIDEO',
            outputCategoryMask: true,
            outputConfidenceMasks: true,
          });
        } catch {
          instance = await vision.ImageSegmenter.createFromOptions(filesetResolver, {
            baseOptions: {
              modelAssetPath: SELFIE_SEGMENTER_MODEL_URL,
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            outputCategoryMask: true,
            outputConfidenceMasks: true,
          });
        }

        if (cancelled) {
          instance.close();
          return;
        }

        const labels = instance.getLabels?.() ?? [];
        personClassIndexRef.current = resolvePersonClassIndex(labels);
        segmenterRef.current = instance;
        setAiStatus('ready');
      } catch (err) {
        if (!cancelled) {
          setAiStatus('error');
          setAiError(
            err instanceof Error ? err.message : 'Unable to load MediaPipe selfie_segmenter',
          );
        }
      }
    }

    void loadSegmenter();

    return () => {
      cancelled = true;
      if (segmenterRef.current) {
        segmenterRef.current.close();
        segmenterRef.current = null;
      } else if (instance) {
        instance.close();
      }
    };
  }, []);

  // Manage single rear-camera video stream (shared by viewport + MediaPipe ImageSegmenter)
  useEffect(() => {
    let cancelled = false;

    const stopStream = () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
    };

    if (!enabled) {
      stopStream();
      setCameraStatus('idle');
      return;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraStatus('unavailable');
      return;
    }

    async function startCamera() {
      setCameraStatus('requesting');
      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: {
              facingMode: { ideal: 'environment' },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: true,
          });
        }

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setCameraStatus('active');
      } catch {
        if (!cancelled) {
          setCameraStatus(simulatorMode ? 'unavailable' : 'denied');
        }
      }
    }

    void startCamera();

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [enabled, simulatorMode]);

  // Run pixel-accurate MediaPipe selfie_segmenter on the current video frame
  const segmentCurrentFrame = useCallback((): {
    result: SegmentationHitResult;
    maskWidth: number;
    maskHeight: number;
  } => {
    const empty: SegmentationHitResult = {
      hit: false,
      centerIsPerson: false,
      personPixels: 0,
      totalPixels: 0,
      coverageRatio: 0,
      nearPersonEdge: false,
    };

    const video = videoRef.current;
    const segmenter = segmenterRef.current;
    if (!video || !segmenter || video.readyState < 2 || video.videoWidth === 0) {
      return { result: empty, maskWidth: 0, maskHeight: 0 };
    }

    if (segmentingRef.current && lastSegmentation) {
      return {
        result: lastSegmentation,
        maskWidth: debugMask?.width ?? video.videoWidth,
        maskHeight: debugMask?.height ?? video.videoHeight,
      };
    }

    segmentingRef.current = true;
    try {
      // MediaPipe VIDEO mode requires strictly monotonically increasing timestamps
      const nowMs = Math.max(performance.now(), lastVideoTimestampRef.current + 1);
      lastVideoTimestampRef.current = nowMs;

      const segResult = segmenter.segmentForVideo(video, nowMs);
      let evaluated = empty;
      let maskWidth = 0;
      let maskHeight = 0;
      const personIdx = personClassIndexRef.current;

      try {
        if (segResult.categoryMask) {
          const catMask = segResult.categoryMask;
          maskWidth = catMask.width;
          maskHeight = catMask.height;
          const bytes = catMask.getAsUint8Array();
          evaluated = evaluateCrosshairCategoryMask(bytes, maskWidth, maskHeight, personIdx, 2);

          if (captureDebugMask) {
            setDebugMask({
              width: maskWidth,
              height: maskHeight,
              data: new Uint8Array(bytes),
              personClassIndex: personIdx,
            });
          }
        } else if (segResult.confidenceMasks && segResult.confidenceMasks.length > 0) {
          const idx = Math.min(personIdx, segResult.confidenceMasks.length - 1);
          const confMask = segResult.confidenceMasks[idx];
          maskWidth = confMask.width;
          maskHeight = confMask.height;
          const floats = confMask.getAsFloat32Array();
          evaluated = evaluateCrosshairConfidenceMask(floats, maskWidth, maskHeight, 0.55, 2);

          if (captureDebugMask) {
            const binary = new Uint8Array(floats.length);
            for (let i = 0; i < floats.length; i++) {
              binary[i] = floats[i] >= 0.55 ? 1 : 0;
            }
            setDebugMask({
              width: maskWidth,
              height: maskHeight,
              data: binary,
              personClassIndex: 1,
            });
          }
        }
      } finally {
        segResult.close();
      }

      setLastSegmentation(evaluated);
      setPersonInCrosshair(evaluated.hit);
      return { result: evaluated, maskWidth, maskHeight };
    } catch {
      return { result: empty, maskWidth: 0, maskHeight: 0 };
    } finally {
      segmentingRef.current = false;
    }
  }, [captureDebugMask, debugMask?.height, debugMask?.width, lastSegmentation]);

  // Clear debug mask buffer immediately when toggle is turned off
  useEffect(() => {
    if (!captureDebugMask) {
      setDebugMask(null);
    }
  }, [captureDebugMask]);

  // Lightweight live crosshair lock loop (~5 FPS for smooth mobile performance)
  useEffect(() => {
    if (!enabled || !autoDetectLive || cameraStatus !== 'active' || aiStatus !== 'ready') {
      return;
    }

    const intervalId = window.setInterval(() => {
      segmentCurrentFrame();
    }, 200);

    return () => {
      window.clearInterval(intervalId);
    };
  }, [enabled, autoDetectLive, cameraStatus, aiStatus, segmentCurrentFrame]);

  return {
    videoRef,
    aiStatus,
    aiError,
    cameraStatus,
    personInCrosshair,
    lastSegmentation,
    debugMask,
    segmentCurrentFrame,
  };
}
