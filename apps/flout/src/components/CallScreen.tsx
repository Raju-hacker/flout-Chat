import { useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MonitorUp,
  Pause,
  PhoneOff,
  Play,
  Smile,
  SwitchCamera,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@project/components/lib/utils';
import { Avatar } from './Brand';
import { getCall, startCall, updateCall } from '../lib/flout.functions';
import {
  gathered,
  getCallChannel,
  ICE,
  openCall,
  postCallSignal,
  setCallMinimized,
  setCallMode,
  useActiveCall,
  type ActiveCall,
} from '../lib/calls';
import { getPrefs } from '../lib/prefs';
import { playAppSound } from '../lib/sounds';
import { formatDuration } from '../lib/queries';

const CALL_REACTIONS = ['❤️', '👍', '😂', '👏', '🔥', '😮'];

export function CallOverlay() {
  const call = useActiveCall();
  return <AnimatePresence>{call && <CallScreen key={call.messageId ?? `${call.conversationId}-${call.role}`} call={call} />}</AnimatePresence>;
}

type Phase = 'connecting' | 'ringing' | 'active' | 'ended';
type FloatingEmoji = { id: number; emoji: string; x: number };

function useCallEngine(call: ActiveCall) {
  const qc = useQueryClient();
  const [phase, setPhase] = useState<Phase>('connecting');
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [hasCamera, setHasCamera] = useState(false);
  const [hasMic, setHasMic] = useState(false);
  const [demoMode, setDemoMode] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [muted, setMuted] = useState(() => getPrefs().callStartMuted);
  const [camOff, setCamOff] = useState(false);
  const [speakerOff, setSpeakerOff] = useState(false);
  const [onHold, setOnHold] = useState(false);
  const [facing, setFacing] = useState<'user' | 'environment'>('user');
  const [audioLevel, setAudioLevel] = useState(0);
  const [floating, setFloating] = useState<FloatingEmoji[]>([]);

  const idRef = useRef(call.messageId);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localRef = useRef<MediaStream | null>(null);
  const screenRef = useRef<MediaStream | null>(null);
  const secondsRef = useRef(0);
  const endedRef = useRef(false);
  const emojiIdRef = useRef(0);

  secondsRef.current = seconds;
  localRef.current = localStream;
  screenRef.current = screenStream;

  const spawnEmoji = (emoji: string, broadcast = false) => {
    const id = ++emojiIdRef.current;
    const x = 18 + Math.random() * 64;
    setFloating(prev => [...prev.slice(-8), { id, emoji, x }]);
    setTimeout(() => setFloating(prev => prev.filter(e => e.id !== id)), 2200);
    if (broadcast && idRef.current) {
      postCallSignal({ type: 'reaction', callId: idRef.current, emoji });
    }
    playAppSound('reaction');
  };

  const finish = (msg?: string, status: 'ended' | 'declined' | 'missed' = 'ended') => {
    if (endedRef.current) return;
    endedRef.current = true;
    playAppSound('call-end');
    if (idRef.current) {
      updateCall({ data: { id: idRef.current, status, durationSec: secondsRef.current } }).catch(() => {});
      postCallSignal({ type: 'end', callId: idRef.current, status: status === 'declined' ? 'declined' : 'ended' });
    }
    localRef.current?.getTracks().forEach(t => t.stop());
    screenRef.current?.getTracks().forEach(t => t.stop());
    pcRef.current?.close();
    qc.invalidateQueries({ queryKey: ['messages'] });
    qc.invalidateQueries({ queryKey: ['conversations'] });
    if (msg) toast(msg);
    setPhase('ended');
    setTimeout(() => openCall(null), 650);
  };

  // Monitor live microphone audio level for speaking indicator ring.
  useEffect(() => {
    if (!localStream || !localStream.getAudioTracks().length || muted || onHold) {
      setAudioLevel(0);
      return;
    }
    let raf = 0;
    let ac: AudioContext | null = null;
    try {
      ac = new AudioContext();
      const src = ac.createMediaStreamSource(localStream);
      const analyser = ac.createAnalyser();
      analyser.fftSize = 128;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const loop = () => {
        analyser.getByteFrequencyData(data);
        const avg = data.reduce((a, b) => a + b, 0) / data.length;
        setAudioLevel(Math.min(1, avg / 55));
        raf = requestAnimationFrame(loop);
      };
      loop();
    } catch {
      /* ignore audio visualizer fallback */
    }
    return () => {
      cancelAnimationFrame(raf);
      void ac?.close();
    };
  }, [localStream, muted, onHold]);

  // Core WebRTC + graceful fallback + BroadcastChannel signaling
  useEffect(() => {
    let stopped = false;
    let poll: ReturnType<typeof setInterval> | undefined;
    let demoConnectTimer: ReturnType<typeof setTimeout> | undefined;
    const prefs = getPrefs();
    const pc = new RTCPeerConnection(ICE);
    pcRef.current = pc;

    const inbound = new MediaStream();
    pc.ontrack = e => {
      inbound.addTrack(e.track);
      setRemoteStream(new MediaStream(inbound.getTracks()));
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        playAppSound('call-connect');
        setPhase('active');
      }
    };

    const ch = getCallChannel();
    const onSignal = async (ev: MessageEvent) => {
      const m = ev.data;
      if (!m || !idRef.current || m.callId !== idRef.current) return;
      if (m.type === 'end') finish(m.status === 'declined' ? 'Call declined' : 'Call ended', m.status);
      else if (m.type === 'reaction') spawnEmoji(m.emoji, false);
      else if (m.type === 'answer' && call.role === 'caller') {
        if (m.answer && !pc.remoteDescription) {
          await pc.setRemoteDescription(JSON.parse(m.answer)).catch(() => {});
        }
        clearTimeout(demoConnectTimer);
        playAppSound('call-connect');
        setPhase('active');
      }
    };
    ch?.addEventListener('message', onSignal);

    const watch = () => {
      poll = setInterval(async () => {
        if (!idRef.current || stopped) return;
        const s = await getCall({ data: { id: idRef.current } }).catch(() => null);
        if (!s) return;
        if (s.status === 'declined') finish('Call declined', 'declined');
        else if (s.status === 'ended') finish('Call ended', 'ended');
        else if (s.status === 'active' && call.role === 'caller') {
          if (s.answer && !pc.remoteDescription) {
            await pc.setRemoteDescription(JSON.parse(s.answer)).catch(() => {});
          }
          clearTimeout(demoConnectTimer);
          setPhase(p => {
            if (p !== 'active') playAppSound('call-connect');
            return 'active';
          });
        }
      }, 1500);
    };

    (async () => {
      let stream: MediaStream | null = null;
      const audioConstraints: MediaTrackConstraints = {
        echoCancellation: true,
        noiseSuppression: prefs.callNoiseSuppression,
        autoGainControl: true,
      };
      const videoConstraints: MediaTrackConstraints = prefs.callHdVideo
        ? { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }
        : { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } };

      if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
        if (call.mode === 'video') {
          try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints, video: videoConstraints });
          } catch {
            // Try video-only or audio-only gracefully before falling back to simulated call.
            try {
              stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints, video: false });
              toast('Camera unavailable — continuing with voice');
            } catch {
              try {
                stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: videoConstraints });
                toast('Microphone unavailable — continuing with camera');
              } catch {
                stream = null;
              }
            }
          }
        } else {
          try {
            stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints, video: false });
          } catch {
            stream = null;
          }
        }
      }

      if (stopped) {
        stream?.getTracks().forEach(t => t.stop());
        return;
      }

      if (stream) {
        setLocalStream(stream);
        setHasMic(stream.getAudioTracks().length > 0);
        setHasCamera(stream.getVideoTracks().length > 0);
        if (prefs.callStartMuted) {
          stream.getAudioTracks().forEach(t => (t.enabled = false));
        }
        stream.getTracks().forEach(t => pc.addTrack(t, stream!));
      } else {
        setDemoMode(true);
        setHasMic(false);
        setHasCamera(false);
      }

      try {
        if (call.role === 'caller') {
          let offerStr = '{}';
          if (stream) {
            await pc.setLocalDescription(await pc.createOffer());
            await gathered(pc);
            offerStr = JSON.stringify(pc.localDescription);
          }
          const { id } = await startCall({ data: { conversationId: call.conversationId, mode: call.mode, offer: offerStr } });
          idRef.current = id;
          postCallSignal({
            type: 'ring',
            callId: id,
            conversationId: call.conversationId,
            mode: call.mode,
            fromName: call.title,
            fromId: call.seed,
          });
          qc.invalidateQueries({ queryKey: ['messages'] });
          qc.invalidateQueries({ queryKey: ['conversations'] });
          setPhase('ringing');
          // In single-device local preview, connect smoothly after a short ring so all call controls can be tested live.
          demoConnectTimer = setTimeout(() => {
            if (!stopped && !endedRef.current) {
              setPhase(p => {
                if (p === 'ringing') {
                  playAppSound('call-connect');
                  updateCall({ data: { id, status: 'active' } }).catch(() => {});
                  return 'active';
                }
                return p;
              });
            }
          }, 2200);
        } else {
          const s = call.messageId ? await getCall({ data: { id: call.messageId } }) : null;
          if (!s || s.status === 'ended' || s.status === 'declined') {
            return finish('This call has ended', 'ended');
          }
          let answerStr: string | undefined;
          if (s.offer && s.offer !== '{}' && stream) {
            await pc.setRemoteDescription(JSON.parse(s.offer)).catch(() => {});
            await pc.setLocalDescription(await pc.createAnswer());
            await gathered(pc);
            answerStr = JSON.stringify(pc.localDescription);
          }
          await updateCall({ data: { id: call.messageId!, status: 'active', answer: answerStr } });
          postCallSignal({ type: 'answer', callId: call.messageId!, answer: answerStr });
          playAppSound('call-connect');
          setPhase('active');
        }
        watch();
      } catch {
        setDemoMode(true);
        setPhase('active');
      }
    })();

    return () => {
      stopped = true;
      clearInterval(poll);
      clearTimeout(demoConnectTimer);
      ch?.removeEventListener('message', onSignal);
      localRef.current?.getTracks().forEach(t => t.stop());
      screenRef.current?.getTracks().forEach(t => t.stop());
      pc.close();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [call.conversationId, call.messageId, call.role]);

  // Ringback sound loop while ringing
  useEffect(() => {
    if (phase !== 'ringing') return;
    playAppSound('ring-out');
    const t = setInterval(() => playAppSound('ring-out'), 2400);
    const giveUp = setTimeout(() => finish('No answer', 'missed'), 45_000);
    return () => {
      clearInterval(t);
      clearTimeout(giveUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  // Duration timer
  useEffect(() => {
    if (phase !== 'active' || onHold) return;
    const t = setInterval(() => setSeconds(s => s + 1), 1000);
    return () => clearInterval(t);
  }, [phase, onHold]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    localRef.current?.getAudioTracks().forEach(t => (t.enabled = !next && !onHold));
  };

  const toggleCamera = async () => {
    const nextOff = !camOff;
    if (!nextOff && (!localRef.current || !localRef.current.getVideoTracks().length)) {
      // Upgrading from voice call to video mid-call.
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing } });
        const track = s.getVideoTracks()[0];
        if (track) {
          const updated = new MediaStream([...(localRef.current?.getTracks() ?? []), track]);
          setLocalStream(updated);
          setHasCamera(true);
          setCallMode('video');
          const sender = pcRef.current?.getSenders().find(x => x.track?.kind === 'video');
          if (sender) await sender.replaceTrack(track);
          else pcRef.current?.addTrack(track, updated);
          setCamOff(false);
          return;
        }
      } catch {
        toast.error('Camera permission not available on this device');
        return;
      }
    }
    setCamOff(nextOff);
    localRef.current?.getVideoTracks().forEach(t => (t.enabled = !nextOff && !onHold));
  };

  const flipCamera = async () => {
    const next = facing === 'user' ? 'environment' : 'user';
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: next } });
      const track = s.getVideoTracks()[0];
      if (!track) return;
      const oldTracks = localRef.current?.getVideoTracks() ?? [];
      oldTracks.forEach(t => {
        t.stop();
        localRef.current?.removeTrack(t);
      });
      const updated = new MediaStream([...(localRef.current?.getAudioTracks() ?? []), track]);
      setLocalStream(updated);
      setHasCamera(true);
      setFacing(next);
      const sender = pcRef.current?.getSenders().find(x => x.track?.kind === 'video');
      if (sender) await sender.replaceTrack(track);
      else pcRef.current?.addTrack(track, updated);
      toast(`Switched to ${next === 'user' ? 'front' : 'rear'} camera`);
    } catch {
      toast.error('No alternate camera available');
    }
  };

  const toggleScreenShare = async () => {
    if (screenRef.current) {
      screenRef.current.getTracks().forEach(t => t.stop());
      setScreenStream(null);
      const camTrack = localRef.current?.getVideoTracks()[0];
      const sender = pcRef.current?.getSenders().find(x => x.track?.kind === 'video');
      if (sender && camTrack) await sender.replaceTrack(camTrack);
      return;
    }
    if (!navigator.mediaDevices?.getDisplayMedia) {
      toast.error('Screen sharing is not supported in this browser');
      return;
    }
    try {
      const ds = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
      const track = ds.getVideoTracks()[0];
      if (!track) return;
      setScreenStream(ds);
      const sender = pcRef.current?.getSenders().find(x => x.track?.kind === 'video');
      if (sender) await sender.replaceTrack(track);
      else pcRef.current?.addTrack(track, ds);
      track.onended = () => {
        setScreenStream(null);
        const camTrack = localRef.current?.getVideoTracks()[0];
        if (sender && camTrack) void sender.replaceTrack(camTrack);
      };
    } catch {
      /* user cancelled picker */
    }
  };

  const toggleHold = () => {
    const next = !onHold;
    setOnHold(next);
    localRef.current?.getAudioTracks().forEach(t => (t.enabled = !next && !muted));
    localRef.current?.getVideoTracks().forEach(t => (t.enabled = !next && !camOff));
  };

  const toggleSpeaker = () => setSpeakerOff(s => !s);

  return {
    phase,
    localStream,
    screenStream,
    remoteStream,
    hasCamera,
    hasMic,
    demoMode,
    seconds,
    muted,
    camOff,
    speakerOff,
    onHold,
    facing,
    audioLevel,
    floating,
    toggleMute,
    toggleCamera,
    flipCamera,
    toggleScreenShare,
    toggleHold,
    toggleSpeaker,
    spawnEmoji,
    hangUp: () => finish(undefined, 'ended'),
  };
}

function CallScreen({ call }: { call: ActiveCall }) {
  const engine = useCallEngine(call);
  const [showReactions, setShowReactions] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const screenVideoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = engine.remoteStream;
      remoteVideoRef.current.muted = engine.speakerOff;
    }
  }, [engine.remoteStream, engine.speakerOff, call.minimized]);

  useEffect(() => {
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = engine.localStream;
    }
  }, [engine.localStream, engine.camOff, engine.hasCamera, call.minimized]);

  useEffect(() => {
    if (screenVideoRef.current) {
      screenVideoRef.current.srcObject = engine.screenStream;
    }
  }, [engine.screenStream, call.minimized]);

  // Keyboard shortcuts during call (M = mute, V = video, Esc = minimize)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'm' || e.key === 'M') engine.toggleMute();
      else if (e.key === 'v' || e.key === 'V') void engine.toggleCamera();
      else if (e.key === 'Escape' && !call.minimized) setCallMinimized(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const statusText = engine.onHold
    ? 'On hold'
    : engine.phase === 'active'
      ? formatDuration(engine.seconds)
      : engine.phase === 'ringing'
        ? 'Ringing…'
        : engine.phase === 'ended'
          ? 'Call ended'
          : 'Connecting…';

  // Floating minimized call pill so users can keep chatting smoothly during calls.
  if (call.minimized) {
    return (
      <motion.div
        initial={{ y: -24, opacity: 0, scale: 0.92 }}
        animate={{ y: 0, opacity: 1, scale: 1 }}
        exit={{ y: -24, opacity: 0, scale: 0.92 }}
        className="navy-panel fixed right-3 top-3 z-[105] flex max-w-[calc(100vw-1.5rem)] items-center gap-3 rounded-full border border-white/15 py-2 pl-2 pr-2 shadow-2xl sm:right-5 sm:top-5"
      >
        <button onClick={() => setCallMinimized(false)} className="flex min-w-0 items-center gap-2.5 text-left">
          <Avatar name={call.title} seed={call.seed} src={call.avatarUrl} size={36} online />
          <div className="min-w-0 pr-1">
            <p className="truncate text-sm font-semibold leading-tight text-white max-w-[120px]">{call.title}</p>
            <p className="text-[11px] text-emerald-300 tabular-nums">{statusText}</p>
          </div>
        </button>
        <button
          onClick={engine.toggleMute}
          aria-label={engine.muted ? 'Unmute' : 'Mute'}
          className={cn(
            'grid h-9 w-9 shrink-0 place-items-center rounded-full transition',
            engine.muted ? 'bg-white text-[#1a2e44]' : 'bg-white/15 text-white hover:bg-white/25',
          )}
        >
          {engine.muted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>
        <button
          onClick={() => setCallMinimized(false)}
          aria-label="Expand call"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25"
        >
          <Maximize2 className="h-4 w-4" />
        </button>
        <button
          onClick={engine.hangUp}
          aria-label="End call"
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-red-500 text-white hover:bg-red-600"
        >
          <PhoneOff className="h-4 w-4" />
        </button>
      </motion.div>
    );
  }

  const showRemoteVideo = !!engine.remoteStream?.getVideoTracks().length;
  const showScreenShare = !!engine.screenStream;
  const showLocalVideo = engine.hasCamera && !engine.camOff && !!engine.localStream;

  return (
    <motion.div
      ref={containerRef}
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="fixed inset-0 z-[105] flex flex-col justify-between overflow-hidden bg-[#0e1b29] text-white"
    >
      {/* Dynamic frosted atmosphere backdrop */}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(50rem_36rem_at_50%_20%,rgba(79,158,166,0.34),transparent_65%),radial-gradient(40rem_30rem_at_85%_85%,rgba(43,72,103,0.5),transparent_60%)]" />

      {/* Remote video or shared screen */}
      {showScreenShare && (
        <video
          ref={screenVideoRef}
          autoPlay
          playsInline
          muted
          className="absolute inset-0 h-full w-full bg-black object-contain"
        />
      )}
      {!showScreenShare && (
        <video
          ref={remoteVideoRef}
          autoPlay
          playsInline
          className={cn('absolute inset-0 h-full w-full object-cover', !showRemoteVideo && 'hidden')}
        />
      )}
      {/* Show crisp local full-screen preview if in video mode with camera and no remote stream yet */}
      {!showScreenShare && !showRemoteVideo && showLocalVideo && call.mode === 'video' && (
        <video
          ref={localVideoRef}
          autoPlay
          playsInline
          muted
          className={cn(
            'absolute inset-0 h-full w-full object-cover opacity-90',
            engine.facing === 'user' && '[transform:scaleX(-1)]',
          )}
        />
      )}
      {(showScreenShare || showRemoteVideo || (showLocalVideo && call.mode === 'video')) && (
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/55 via-transparent to-black/70" />
      )}

      {/* Floating emoji reactions */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <AnimatePresence>
          {engine.floating.map(item => (
            <motion.span
              key={item.id}
              initial={{ opacity: 0, y: 0, scale: 0.5 }}
              animate={{ opacity: [0, 1, 1, 0], y: -260, scale: [0.5, 1.35, 1.1] }}
              exit={{ opacity: 0 }}
              transition={{ duration: 2.1, ease: 'easeOut' }}
              style={{ left: `${item.x}%` }}
              className="absolute bottom-32 text-4xl drop-shadow-xl"
            >
              {item.emoji}
            </motion.span>
          ))}
        </AnimatePresence>
      </div>

      {/* Top bar */}
      <div className="relative z-10 flex items-center justify-between gap-3 px-4 pt-4 sm:px-6 sm:pt-6 pt-safe">
        <button
          onClick={() => setCallMinimized(true)}
          aria-label="Minimize call"
          className="grid h-11 w-11 place-items-center rounded-full bg-white/15 backdrop-blur-md transition hover:bg-white/25"
        >
          <Minimize2 className="h-5 w-5" />
        </button>

        <div className="text-center">
          <p className="font-serif text-lg font-bold leading-tight drop-shadow sm:text-xl">{call.title}</p>
          <p className="text-xs text-white/80 tabular-nums drop-shadow">
            {call.mode === 'video' ? 'Video call' : 'Voice call'} · {statusText}
            {engine.demoMode && ' · Preview mode'}
          </p>
        </div>

        <button
          onClick={engine.toggleSpeaker}
          aria-label={engine.speakerOff ? 'Unmute speaker' : 'Mute speaker'}
          className={cn(
            'grid h-11 w-11 place-items-center rounded-full backdrop-blur-md transition',
            engine.speakerOff ? 'bg-white text-[#0e1b29]' : 'bg-white/15 hover:bg-white/25',
          )}
        >
          {engine.speakerOff ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
        </button>
      </div>

      {/* Center avatar when audio call or camera off */}
      {(!showRemoteVideo && !showScreenShare && !(showLocalVideo && call.mode === 'video')) && (
        <div className="relative z-10 flex flex-col items-center gap-5 px-6 text-center">
          <div className="relative">
            <motion.div
              animate={{
                scale: engine.phase === 'ringing' ? [1, 1.18, 1] : 1 + engine.audioLevel * 0.25,
                opacity: engine.phase === 'ringing' ? [0.45, 0.12, 0.45] : 0.28 + engine.audioLevel * 0.4,
              }}
              transition={{ duration: engine.phase === 'ringing' ? 1.8 : 0.12, repeat: engine.phase === 'ringing' ? Infinity : 0 }}
              className="absolute -inset-6 rounded-full bg-teal-400/35 blur-xl"
            />
            <div className="relative rounded-full p-2 ring-4 ring-white/20">
              <Avatar name={call.title} seed={call.seed} src={call.avatarUrl} size={132} />
            </div>
          </div>
          {engine.onHold && (
            <p className="rounded-full bg-amber-500/20 px-4 py-1.5 text-sm font-semibold text-amber-200">Call paused — tap resume to continue</p>
          )}
          {engine.demoMode && (
            <p className="max-w-xs text-xs text-white/65">
              Camera or microphone isn&apos;t available in this browser context. All call controls are active in preview mode.
            </p>
          )}
        </div>
      )}

      {/* Draggable local PiP when remote/screen video is active */}
      {showLocalVideo && (showRemoteVideo || showScreenShare) && (
        <motion.video
          drag
          dragConstraints={containerRef}
          dragMomentum={false}
          ref={localVideoRef}
          autoPlay
          playsInline
          muted
          className={cn(
            'absolute right-4 top-20 z-20 h-36 w-24 cursor-grab rounded-2xl object-cover shadow-2xl ring-2 ring-white/30 active:cursor-grabbing sm:h-48 sm:w-32',
            engine.facing === 'user' && '[transform:scaleX(-1)]',
          )}
        />
      )}

      {/* Bottom control dock */}
      <div className="relative z-10 flex flex-col items-center gap-3 px-4 pb-6 sm:pb-8 pb-safe">
        <AnimatePresence>
          {showReactions && (
            <motion.div
              initial={{ opacity: 0, y: 10, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.92 }}
              className="flex items-center gap-1 rounded-full bg-black/50 px-3 py-1.5 backdrop-blur-xl ring-1 ring-white/15"
            >
              {CALL_REACTIONS.map(emoji => (
                <button
                  key={emoji}
                  onClick={() => {
                    engine.spawnEmoji(emoji, true);
                    setShowReactions(false);
                  }}
                  className="grid h-10 w-10 place-items-center rounded-full text-2xl transition hover:scale-125"
                >
                  {emoji}
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Secondary & primary buttons — wraps cleanly on tiny screens */}
        <div className="flex max-w-xl flex-wrap items-center justify-center gap-2.5 rounded-[2rem] bg-black/35 p-2.5 backdrop-blur-2xl ring-1 ring-white/15 sm:gap-3 sm:p-3">
          <CallBtn label={engine.muted ? 'Unmute (M)' : 'Mute (M)'} active={engine.muted} onClick={engine.toggleMute}>
            {engine.muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          </CallBtn>

          <CallBtn label={engine.camOff || !engine.hasCamera ? 'Start video (V)' : 'Stop video (V)'} active={engine.hasCamera && engine.camOff} onClick={engine.toggleCamera}>
            {engine.hasCamera && !engine.camOff ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
          </CallBtn>

          {engine.hasCamera && !engine.camOff && (
            <CallBtn label="Flip camera" onClick={engine.flipCamera}>
              <SwitchCamera className="h-5 w-5" />
            </CallBtn>
          )}

          <CallBtn label={engine.screenStream ? 'Stop sharing' : 'Share screen'} active={!!engine.screenStream} onClick={engine.toggleScreenShare}>
            <MonitorUp className="h-5 w-5" />
          </CallBtn>

          <CallBtn label={engine.onHold ? 'Resume' : 'Hold'} active={engine.onHold} onClick={engine.toggleHold}>
            {engine.onHold ? <Play className="h-5 w-5" /> : <Pause className="h-5 w-5" />}
          </CallBtn>

          <CallBtn label="Reactions" active={showReactions} onClick={() => setShowReactions(v => !v)}>
            <Smile className="h-5 w-5" />
          </CallBtn>

          <button
            onClick={engine.hangUp}
            aria-label="End call"
            className="grid h-12 w-14 place-items-center rounded-full bg-red-500 text-white shadow-lg transition hover:bg-red-600 active:scale-95 sm:h-13 sm:w-16"
          >
            <PhoneOff className="h-5 w-5" />
          </button>
        </div>
        <p className="hidden text-[11px] text-white/50 sm:block">Press M to mute · V for video · Esc to minimize</p>
      </div>
    </motion.div>
  );
}

function CallBtn({
  children,
  label,
  onClick,
  active,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={cn(
        'grid h-12 w-12 place-items-center rounded-full backdrop-blur-xl transition active:scale-95 sm:h-13 sm:w-13',
        active ? 'bg-white text-[#0e1b29]' : 'bg-white/15 text-white hover:bg-white/25',
      )}
    >
      {children}
    </button>
  );
}
