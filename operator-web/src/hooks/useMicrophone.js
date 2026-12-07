import { useCallback, useEffect, useRef, useState } from 'react';

export const BAR_COUNT = 10;
const SENSITIVITY = 4; // 막대가 너무 안 오르면 키우고, 너무 잘 오르면 줄이세요
const WORKLET_URL = '/pcm-worklet.js'; // public/pcm-worklet.js (16kHz mono PCM16, 100ms)

export const MIC_ERROR_MESSAGES = {
  denied: '마이크 권한이 필요해요. 브라우저 설정에서 마이크 접근을 허용해주세요.',
  notfound: '사용 가능한 마이크를 찾을 수 없어요. 장치를 연결한 뒤 다시 시도해주세요.',
  disconnected: '마이크 연결이 끊어졌어요. 장치를 확인한 뒤 다시 시도해주세요.',
  insecure: '이 주소에서는 마이크를 쓸 수 없어요. localhost 또는 https로 접속해주세요.',
  unknown: '마이크를 시작하지 못했어요. 다시 시도해주세요.',
};

function toErrorType(err) {
  switch (err?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'denied';
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'notfound';
    default:
      return 'unknown';
  }
}

// 마이크 수음 (OP-01). onAudio(ArrayBuffer) 로 100ms 단위 PCM16 을 넘긴다.
export default function useMicrophone({ onAudio } = {}) {
  const [status, setStatus] = useState('idle'); // 'idle' | 'requesting' | 'connected' | 'error'
  const [errorType, setErrorType] = useState(null);
  const [devices, setDevices] = useState([]);
  const [deviceId, setDeviceId] = useState('default');
  const [level, setLevel] = useState(0);

  const streamRef = useRef(null);
  const audioCtxRef = useRef(null);
  const workletRef = useRef(null);
  const resumeRef = useRef(null);
  const rafRef = useRef(0);
  const lastLevelRef = useRef(0);
  const deviceIdRef = useRef('default');
  const startSeqRef = useRef(0); // 늦게 끝난 start() 결과를 버리기 위한 번호
  const onAudioRef = useRef(onAudio);

  useEffect(() => {
    onAudioRef.current = onAudio;
  });

  const stopStream = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    if (workletRef.current) {
      workletRef.current.port.onmessage = null;
      workletRef.current.disconnect();
      workletRef.current = null;
    }
    if (resumeRef.current) {
      window.removeEventListener('pointerdown', resumeRef.current);
      resumeRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => {
      track.onended = null;
      track.stop();
    });
    streamRef.current = null;
    audioCtxRef.current?.close().catch(() => {});
    audioCtxRef.current = null;
    lastLevelRef.current = 0;
    setLevel(0);
  }, []);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    const all = await navigator.mediaDevices.enumerateDevices();
    setDevices(all.filter((d) => d.kind === 'audioinput' && d.deviceId !== 'communications'));
  }, []);

  const start = useCallback(
    async (id) => {
      const targetId = typeof id === 'string' ? id : deviceIdRef.current;

      if (!navigator.mediaDevices?.getUserMedia) {
        setErrorType('insecure');
        setStatus('error');
        return false;
      }

      const seq = ++startSeqRef.current;
      stopStream();
      setErrorType(null);
      setStatus('requesting');

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: true,
            ...(targetId !== 'default' && { deviceId: { exact: targetId } }),
          },
        });
        if (seq !== startSeqRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return false;
        }
        streamRef.current = stream;

        const track = stream.getAudioTracks()[0];
        track.onended = () => {
          stopStream();
          setErrorType('disconnected');
          setStatus('error');
        };

        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);

        // 볼륨 게이지 (OP-06)
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        source.connect(analyser);
        const buf = new Uint8Array(analyser.fftSize);
        const tick = () => {
          analyser.getByteTimeDomainData(buf);
          let sum = 0;
          for (let i = 0; i < buf.length; i += 1) {
            const n = (buf[i] - 128) / 128;
            sum += n * n;
          }
          const rms = Math.sqrt(sum / buf.length);
          const bars = Math.min(BAR_COUNT, Math.round(rms * SENSITIVITY * BAR_COUNT));
          if (bars !== lastLevelRef.current) {
            lastLevelRef.current = bars;
            setLevel(bars);
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        tick();

        // 서버 전송용 PCM16 (OP-01)
        try {
          await ctx.audioWorklet.addModule(WORKLET_URL);
          if (seq !== startSeqRef.current) return false;
          const node = new AudioWorkletNode(ctx, 'pcm-worklet');
          node.port.onmessage = (e) => onAudioRef.current?.(e.data);
          source.connect(node);
          workletRef.current = node;
        } catch (err) {
          console.warn('[mic] PCM 워크렛을 불러오지 못해 서버로 오디오를 보내지 못해요.', err);
        }

        // 사용자 조작 전에는 AudioContext 가 멈춰 있을 수 있어 첫 클릭 때 다시 깨운다
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
          const resume = () => ctx.resume().catch(() => {});
          window.addEventListener('pointerdown', resume, { once: true });
          resumeRef.current = resume;
        }

        deviceIdRef.current = targetId;
        setDeviceId(targetId);
        setStatus('connected');
        await refreshDevices();
        return true;
      } catch (err) {
        if (seq !== startSeqRef.current) return false;
        stopStream();
        setErrorType(toErrorType(err));
        setStatus('error');
        return false;
      }
    },
    [refreshDevices, stopStream],
  );

  const stop = useCallback(() => {
    startSeqRef.current += 1;
    stopStream();
    setErrorType(null);
    setStatus('idle');
  }, [stopStream]);

  const selectDevice = useCallback(
    (id) => {
      deviceIdRef.current = id;
      setDeviceId(id);
      if (streamRef.current) start(id);
    },
    [start],
  );

  useEffect(() => {
    refreshDevices();
    const md = navigator.mediaDevices;
    md?.addEventListener?.('devicechange', refreshDevices);
    const seqRef = startSeqRef;
    return () => {
      md?.removeEventListener?.('devicechange', refreshDevices);
      // 화면을 떠나면 수음 종료 (OP-01)
      seqRef.current += 1;
      stopStream();
    };
  }, [refreshDevices, stopStream]);

  return { status, errorType, devices, deviceId, level, start, stop, selectDevice };
}
