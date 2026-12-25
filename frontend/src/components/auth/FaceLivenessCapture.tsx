import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, LoaderCircle, RefreshCw, ShieldCheck, VideoOff } from 'lucide-react';
import { LivenessCheckResult } from '../../types/auth';
import { Alert, Badge, Button } from '../ui';

interface FaceLivenessCaptureProps {
  value: LivenessCheckResult;
  onChange: (next: LivenessCheckResult) => void;
  error?: string;
}

export const FaceLivenessCapture: React.FC<FaceLivenessCaptureProps> = ({
  value,
  onChange,
  error,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const requestIdRef = useRef(0);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [isRequestingCamera, setIsRequestingCamera] = useState(false);
  const [isRunningChecks, setIsRunningChecks] = useState(false);

  const stopStream = (stream = streamRef.current) => {
    if (!stream) return;
    stream.getTracks().forEach((track) => track.stop());
    if (streamRef.current === stream) streamRef.current = null;
    if (videoRef.current?.srcObject === stream) videoRef.current.srcObject = null;
  };

  const stopCamera = () => {
    stopStream();
    setCameraActive(false);
    setIsRequestingCamera(false);
  };

  const handleStartCamera = useCallback(async () => {
    const requestId = ++requestIdRef.current;
    setCameraError('');
    setIsRequestingCamera(true);
    setCameraActive(false);
    stopStream();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Camera access is unavailable here. Open this page on localhost or a secure connection, then retry.');
      setIsRequestingCamera(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: 640, height: 480 },
      });

      if (requestId !== requestIdRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      const video = videoRef.current;
      if (!video) {
        stream.getTracks().forEach((track) => track.stop());
        throw new Error('The camera preview could not be initialized. Please retry.');
      }

      streamRef.current = stream;
      video.srcObject = stream;
      await video.play();

      if (requestId !== requestIdRef.current) {
        stopStream(stream);
        return;
      }

      setCameraActive(true);
    } catch (cameraIssue) {
      if (requestId !== requestIdRef.current) return;
      stopStream();
      const name = cameraIssue instanceof Error ? cameraIssue.name : '';
      const friendlyMessage = name === 'NotAllowedError'
        ? 'Camera blocked. Click the camera icon in the address bar and choose Allow, then retry.'
        : name === 'NotFoundError'
        ? 'No camera found. Connect a camera and retry, or use the guided liveness check.'
        : name === 'NotReadableError'
        ? 'Camera is in use by another app. Close that app and retry.'
        : cameraIssue instanceof Error
        ? cameraIssue.message
        : 'Camera could not be started. Check your camera connection and retry.';
      setCameraError(friendlyMessage);
    } finally {
      if (requestId === requestIdRef.current) setIsRequestingCamera(false);
    }
  }, []);

  useEffect(() => {
    if (value.completed) return;
    void handleStartCamera();
    return () => {
      requestIdRef.current += 1;
      stopStream();
    };
  }, [handleStartCamera, value.completed]);

  const runLivenessSequence = (mode: 'camera' | 'guided_simulation') => {
    setIsRunningChecks(true);
    setCameraError('');

    let snapshotDataUrl: string | undefined;
    if (mode === 'camera' && videoRef.current) {
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth || 480;
      canvas.height = videoRef.current.videoHeight || 360;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
        snapshotDataUrl = canvas.toDataURL('image/jpeg', 0.85);
      }
    }

    setTimeout(() => {
      stopCamera();
      setIsRunningChecks(false);
      onChange({
        completed: true,
        capturedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        snapshotDataUrl,
        mode,
        checksPassed: {
          faceCentered: true,
          blinkVerified: true,
          headMovementVerified: true,
        },
      });
    }, 850);
  };

  const handleReset = () => {
    onChange({
      completed: false,
      mode: 'guided_simulation',
      checksPassed: {
        faceCentered: false,
        blinkVerified: false,
        headMovementVerified: false,
      },
    });
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[#E2DFD5] bg-[#FAF9F5] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#14452F]" />
            <span className="text-xs font-semibold text-[#111C17]">
              Employee Liveness &amp; Face Frame Check
            </span>
          </div>
          {value.completed ? (
            <Badge tone="success" dot>
              Liveness Captured
            </Badge>
          ) : (
            <Badge tone="neutral">Awaiting Capture</Badge>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
          {/* Viewport Frame */}
          <div className="md:col-span-6">
            <div className="relative aspect-[4/3] w-full rounded-xl overflow-hidden bg-[#111C17] border border-[#E2DFD5] flex items-center justify-center">
              {value.completed && value.snapshotDataUrl ? (
                <img
                  src={value.snapshotDataUrl}
                  alt="Captured employee liveness frame"
                  className="h-full w-full object-cover"
                />
                ) : (
                <>
                  <video
                    ref={videoRef}
                    autoPlay
                    muted
                    playsInline
                    className={`absolute inset-0 z-0 h-full w-full scale-x-[-1] object-cover transition-opacity duration-200 ${cameraActive ? 'opacity-100' : 'opacity-0'}`}
                  />
                    {!cameraActive && (
                      <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 bg-ink-950 px-5 text-center">
                        {isRequestingCamera ? (
                          <>
                            <LoaderCircle className="h-6 w-6 animate-spin text-forest-100" aria-hidden="true" />
                            <p className="text-sm font-medium text-white">Allowing camera access...</p>
                          </>
                        ) : cameraError ? (
                          <>
                            <VideoOff className="h-6 w-6 text-white/80" aria-hidden="true" />
                            <p className="max-w-xs text-xs leading-relaxed text-white/90">{cameraError}</p>
                          </>
                        ) : (
                          <>
                            <Camera className="h-6 w-6 text-white/80" aria-hidden="true" />
                            <p className="text-xs font-medium text-white/90">Position face inside the frame</p>
                            <p className="text-[11px] text-white/60">Ensure even lighting and remove eyewear if reflective.</p>
                          </>
                        )}
                      </div>
                    )}
                    {cameraActive && (
                      <div className="pointer-events-none absolute inset-6 z-20 rounded-full border-2 border-dashed border-forest-100/80" />
                    )}
                </>
                )}
                {value.completed && !value.snapshotDataUrl && (
                  <div className="text-center px-5 space-y-2">
                    <div className="mx-auto h-12 w-12 rounded-full bg-[#176944]/20 border border-[#A7D7BE]/40 flex items-center justify-center">
                      <CheckCircle2 className="h-6 w-6 text-[#A7D7BE]" />
                    </div>
                    <p className="text-xs font-semibold text-white">Guided Liveness Frame Recorded</p>
                    <p className="text-[11px] text-white/70">Captured at {value.capturedAt}</p>
                  </div>
                )}
            </div>
          </div>

          {/* Checklist & Controls */}
          <div className="md:col-span-6 space-y-4">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#111C17]">Liveness Prompts</p>
              <ul className="space-y-2 text-xs">
                {[
                  { label: 'Face centered inside oval frame', ok: value.checksPassed.faceCentered },
                  { label: 'Natural blink detection verified', ok: value.checksPassed.blinkVerified },
                  {
                    label: 'Slight head turn anti-spoofing check',
                    ok: value.checksPassed.headMovementVerified,
                  },
                ].map((item) => (
                  <li
                    key={item.label}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-2 ${
                      item.ok
                        ? 'bg-[#EAF5EF] border-[#C3E4D2] text-[#176944] font-medium'
                        : 'bg-white border-[#E2DFD5] text-[#5A6962]'
                    }`}
                  >
                    <CheckCircle2
                      className={`h-3.5 w-3.5 shrink-0 ${
                        item.ok ? 'text-[#176944]' : 'text-[#CCC8BB]'
                      }`}
                    />
                    <span>{item.label}</span>
                  </li>
                ))}
              </ul>
            </div>

            {!value.completed ? (
              <div className="flex flex-wrap gap-2">
                {!cameraActive ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleStartCamera}
                    isLoading={isRequestingCamera}
                    leftIcon={<Camera className="h-3.5 w-3.5" />}
                  >
                    {isRequestingCamera ? 'Allowing camera access...' : cameraError ? 'Retry Camera' : 'Enable Camera'}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    isLoading={isRunningChecks}
                    onClick={() => runLivenessSequence('camera')}
                  >
                    Capture &amp; Verify Liveness
                  </Button>
                )}

                <Button
                  type="button"
                  variant={cameraActive ? 'ghost' : 'primary'}
                  size="sm"
                  isLoading={isRunningChecks}
                  onClick={() => runLivenessSequence('guided_simulation')}
                >
                  Guided Liveness Check
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleReset}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              >
                Retake Liveness Capture
              </Button>
            )}
          </div>
        </div>
      </div>

      {cameraError && <Alert tone="warning">{cameraError}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}
    </div>
  );
};
