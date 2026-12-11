"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { DEFAULT_AVATAR_URL } from "@/lib/format";
import type { DmProfileSummary } from "@/lib/dm-data";
import { useMimi } from "@/components/MimiContext";
import {
  FlipCameraIcon,
  ImageIcon,
  MaximizeIcon,
  MicIcon,
  MicOffIcon,
  MinimizeIcon,
  PhoneIcon,
  PhoneOffIcon,
  ScreenShareIcon,
  VideoIcon,
  VideoOffIcon,
} from "@/components/MimiIcons";

export type CallMode = "audio" | "video" | "screen";
export type CallStatus = "idle" | "ringing" | "incoming" | "connecting" | "active";

interface CallInvitePayload {
  callId: string;
  mode: CallMode;
  from: DmProfileSummary;
}

interface PeerMediaState {
  micMuted: boolean;
  camEnabled: boolean;
  screenSharing: boolean;
}

interface ExtendedDisplayMediaOptions extends DisplayMediaStreamOptions {
  selfBrowserSurface?: "include" | "exclude";
  systemAudio?: "include" | "exclude";
  suppressLocalAudioPlayback?: boolean;
  surfaceSwitching?: "include" | "exclude";
}

interface MimiAndroidBridge {
  isAvailable?: () => boolean;
  startScreenShare?: () => void;
  stopScreenShare?: () => void;
  setCallActive?: (active: boolean) => void;
}

declare global {
  interface Window {
    MimiAndroid?: MimiAndroidBridge;
    __mimiNativeScreenReady?: (port: number, width: number, height: number) => void;
    __mimiNativeScreenError?: (message: string) => void;
    __mimiNativeScreenStopped?: () => void;
  }
}

interface CallContextValue {
  status: CallStatus;
  mode: CallMode;
  partner: DmProfileSummary | null;
  startCall: (partner: DmProfileSummary, mode: CallMode) => Promise<void>;
  hangUp: () => void;
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
  { urls: "stun:stun2.l.google.com:19302" },
  { urls: "stun:stun.cloudflare.com:3478" },
];

const CallContext = createContext<CallContextValue | null>(null);

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function subscribeChannel(channel: RealtimeChannel): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error("Tempo esgotado ao conectar canal de chamada."));
    }, 8000);

    channel.subscribe((state) => {
      if (state === "SUBSCRIBED") {
        clearTimeout(timer);
        resolve();
      } else if (state === "CHANNEL_ERROR" || state === "TIMED_OUT") {
        clearTimeout(timer);
        reject(new Error("Falha ao conectar canal de chamada em tempo real."));
      }
    });
  });
}

function describeMediaError(err: unknown): string {
  if (err instanceof DOMException) {
    if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
      return "Permissão de microfone/câmera ou tela negada no navegador.";
    }
    if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError") {
      return "Nenhum microfone ou câmera foi encontrado neste dispositivo.";
    }
    if (err.name === "NotReadableError") {
      return "O microfone ou câmera já está sendo usado por outro aplicativo.";
    }
  }
  return err instanceof Error
    ? err.message
    : "Não foi possível acessar áudio/vídeo neste navegador.";
}

export function CallProvider({ children }: { children: React.ReactNode }) {
  const supabase = useMemo(() => createClient(), []);
  const { profile, openAuthModal, showToast } = useMimi();

  const [status, setStatus] = useState<CallStatus>("idle");
  const [mode, setMode] = useState<CallMode>("audio");
  const [partner, setPartner] = useState<DmProfileSummary | null>(null);
  const [minimized, setMinimized] = useState(false);
  const [theaterFullscreen, setTheaterFullscreen] = useState(false);
  const [browserFullscreenTarget, setBrowserFullscreenTarget] = useState<
    "card" | "stage" | null
  >(null);
  const [elapsedSec, setElapsedSec] = useState(0);

  const [micMuted, setMicMuted] = useState(false);
  const [camEnabled, setCamEnabled] = useState(false);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("user");
  const [screenSharing, setScreenSharing] = useState(false);
  const [mobileShareOpen, setMobileShareOpen] = useState(false);
  const [pendingShareTarget, setPendingShareTarget] =
    useState<DmProfileSummary | null>(null);
  const [remoteHasVideo, setRemoteHasVideo] = useState(false);
  const [peerState, setPeerState] = useState<PeerMediaState>({
    micMuted: false,
    camEnabled: false,
    screenSharing: false,
  });

  const statusRef = useRef<CallStatus>("idle");
  const callIdRef = useRef<string | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const roomChannelRef = useRef<RealtimeChannel | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const pendingIceRef = useRef<RTCIceCandidateInit[]>([]);
  const ringTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const invitePulseRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const disconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const canvasKeepaliveRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const keepaliveAudioCtxRef = useRef<AudioContext | null>(null);
  const nativeScreenWsRef = useRef<WebSocket | null>(null);
  const stopScreenShareRef = useRef<() => Promise<void>>(async () => {});
  const mobileShareFileRef = useRef<HTMLInputElement>(null);

  const remoteAudioRef = useRef<HTMLAudioElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const callCardRef = useRef<HTMLDivElement>(null);
  const callStageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    statusRef.current = status;
    if (typeof window !== "undefined") {
      window.MimiAndroid?.setCallActive?.(status !== "idle");
    }
  }, [status]);

  // Call duration timer
  useEffect(() => {
    if (status !== "active") {
      setElapsedSec(0);
      return;
    }
    const timer = setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [status]);

  const syncVideoElements = useCallback(() => {
    if (remoteAudioRef.current) {
      remoteAudioRef.current.srcObject = remoteStreamRef.current;
    }
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStreamRef.current;
    }
    if (localVideoRef.current) {
      localVideoRef.current.srcObject =
        screenStreamRef.current ?? localStreamRef.current;
    }
  }, []);

  useEffect(() => {
    syncVideoElements();
  }, [
    status,
    minimized,
    camEnabled,
    screenSharing,
    remoteHasVideo,
    syncVideoElements,
  ]);

  const cleanupCall = useCallback(() => {
    if (ringTimerRef.current) {
      clearTimeout(ringTimerRef.current);
      ringTimerRef.current = null;
    }
    if (invitePulseRef.current) {
      clearInterval(invitePulseRef.current);
      invitePulseRef.current = null;
    }
    if (disconnectTimerRef.current) {
      clearTimeout(disconnectTimerRef.current);
      disconnectTimerRef.current = null;
    }
    if (canvasKeepaliveRef.current) {
      clearInterval(canvasKeepaliveRef.current);
      canvasKeepaliveRef.current = null;
    }
    if (nativeScreenWsRef.current) {
      try {
        nativeScreenWsRef.current.close();
      } catch {
        // Ignore close error
      }
      nativeScreenWsRef.current = null;
    }
    if (typeof window !== "undefined") {
      delete window.__mimiNativeScreenStopped;
      window.MimiAndroid?.stopScreenShare?.();
      window.MimiAndroid?.setCallActive?.(false);
    }
    if (keepaliveAudioCtxRef.current) {
      void keepaliveAudioCtxRef.current.close().catch(() => {});
      keepaliveAudioCtxRef.current = null;
    }
    if (
      typeof document !== "undefined" &&
      document.pictureInPictureElement
    ) {
      void document.exitPictureInPicture().catch(() => {});
    }

    if (pcRef.current) {
      pcRef.current.onicecandidate = null;
      pcRef.current.ontrack = null;
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }

    if (roomChannelRef.current) {
      void supabase.removeChannel(roomChannelRef.current);
      roomChannelRef.current = null;
    }

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    remoteStreamRef.current = null;
    pendingIceRef.current = [];
    callIdRef.current = null;

    setStatus("idle");
    setPartner(null);
    setMinimized(false);
    setTheaterFullscreen(false);
    setBrowserFullscreenTarget(null);
    setMicMuted(false);
    setCamEnabled(false);
    setFacingMode("user");
    setScreenSharing(false);
    setMobileShareOpen(false);
    setPendingShareTarget(null);
    setRemoteHasVideo(false);
    setPeerState({ micMuted: false, camEnabled: false, screenSharing: false });

    if (typeof document !== "undefined" && document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
  }, [supabase]);

  useEffect(() => {
    if (typeof document === "undefined") return;
    function handleFullscreenChange() {
      const fsEl = document.fullscreenElement;
      if (!fsEl) {
        setBrowserFullscreenTarget(null);
      } else if (fsEl === callCardRef.current) {
        setBrowserFullscreenTarget("card");
      } else if (fsEl === callStageRef.current) {
        setBrowserFullscreenTarget("stage");
      }
    }
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
    };
  }, []);

  const toggleCallFullscreen = useCallback(async () => {
    setMinimized(false);
    if (typeof document !== "undefined" && document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
      setTheaterFullscreen(false);
      return;
    }
    if (theaterFullscreen) {
      setTheaterFullscreen(false);
      return;
    }
    const cardEl = callCardRef.current;
    if (cardEl?.requestFullscreen) {
      try {
        await cardEl.requestFullscreen();
        return;
      } catch {
        // Fallback to theater fullscreen below
      }
    }
    setTheaterFullscreen(true);
  }, [theaterFullscreen]);

  const toggleStageFullscreen = useCallback(async () => {
    setMinimized(false);
    if (typeof document !== "undefined" && document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
      setTheaterFullscreen(false);
      return;
    }
    const stageEl = callStageRef.current;
    if (stageEl?.requestFullscreen) {
      try {
        await stageEl.requestFullscreen();
        return;
      } catch {
        // Fallback to theater fullscreen below
      }
    }
    setTheaterFullscreen((v) => !v);
  }, []);

  const toggleLocalPreviewFullscreen = useCallback(async () => {
    const vidEl = localVideoRef.current;
    if (typeof document !== "undefined" && document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
      return;
    }
    if (vidEl?.requestFullscreen) {
      try {
        await vidEl.requestFullscreen();
        return;
      } catch {
        // Ignore if blocked
      }
    }
    await toggleStageFullscreen();
  }, [toggleStageFullscreen]);

  // Prevent background tab throttling & warn before unloading same tab during an active call
  useEffect(() => {
    if (status === "idle") return;

    if (typeof window !== "undefined") {
      if (!keepaliveAudioCtxRef.current && typeof AudioContext !== "undefined") {
        try {
          const ctx = new AudioContext();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          gain.gain.value = 0.0001;
          osc.frequency.value = 200;
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start();
          keepaliveAudioCtxRef.current = ctx;
        } catch {
          // Ignore if AudioContext cannot start
        }
      }

      const handleVisibility = () => {
        const ctx = keepaliveAudioCtxRef.current;
        if (ctx && ctx.state === "suspended") {
          void ctx.resume().catch(() => {});
        }
        syncVideoElements();
      };

      const handleBeforeUnload = (e: BeforeUnloadEvent) => {
        e.preventDefault();
        e.returnValue = "";
      };

      document.addEventListener("visibilitychange", handleVisibility);
      window.addEventListener("beforeunload", handleBeforeUnload);

      return () => {
        document.removeEventListener("visibilitychange", handleVisibility);
        window.removeEventListener("beforeunload", handleBeforeUnload);
      };
    }
  }, [status, syncVideoElements]);

  const togglePictureInPicture = useCallback(async () => {
    if (typeof document === "undefined") return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
        return;
      }
      const remoteVid = remoteVideoRef.current;
      const localVid = localVideoRef.current;
      const candidate =
        (remoteHasVideo || peerState.camEnabled || peerState.screenSharing) &&
        remoteVid?.srcObject
          ? remoteVid
          : (camEnabled || screenSharing) && localVid?.srcObject
          ? localVid
          : null;

      if (!candidate || typeof candidate.requestPictureInPicture !== "function") {
        setMinimized(true);
        showToast(
          "Chamada minimizada em segundo plano (PiP de vídeo disponível quando câmera ou tela estiverem ativas)."
        );
        return;
      }
      await candidate.requestPictureInPicture();
    } catch {
      setMinimized(true);
    }
  }, [
    camEnabled,
    peerState.camEnabled,
    peerState.screenSharing,
    remoteHasVideo,
    screenSharing,
    showToast,
  ]);

  useEffect(() => {
    if (status !== "active" || typeof navigator === "undefined") return;
    if (!("mediaSession" in navigator)) return;
    try {
      navigator.mediaSession.setActionHandler(
        "enterpictureinpicture" as MediaSessionAction,
        () => {
          void togglePictureInPicture();
        }
      );
      return () => {
        try {
          navigator.mediaSession.setActionHandler(
            "enterpictureinpicture" as MediaSessionAction,
            null
          );
        } catch {
          // Ignore unsupported cleanup
        }
      };
    } catch {
      // Ignore if browser does not support enterpictureinpicture action
    }
  }, [status, togglePictureInPicture]);

  useEffect(() => {
    return () => {
      cleanupCall();
    };
  }, [cleanupCall]);

  const sendMediaState = useCallback(
    (next: PeerMediaState) => {
      const ch = roomChannelRef.current;
      if (!ch) return;
      void ch.send({
        type: "broadcast",
        event: "call:media-state",
        payload: next,
      });
    },
    []
  );

  const flushPendingIce = useCallback(async (pc: RTCPeerConnection) => {
    const queued = [...pendingIceRef.current];
    pendingIceRef.current = [];
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // Ignore stale candidate
      }
    }
  }, []);

  const createPeerConnection = useCallback(
    (roomChannel: RealtimeChannel) => {
      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      const remoteStream = new MediaStream();
      remoteStreamRef.current = remoteStream;

      const localStream = localStreamRef.current;
      if (localStream) {
        localStream.getTracks().forEach((track) => {
          pc.addTrack(track, localStream);
        });
      }

      const screenStream = screenStreamRef.current;
      if (screenStream) {
        screenStream.getVideoTracks().forEach((track) => {
          pc.addTrack(track, screenStream);
        });
      }

      pc.onicecandidate = (e) => {
        if (e.candidate) {
          void roomChannel.send({
            type: "broadcast",
            event: "webrtc:ice",
            payload: { candidate: e.candidate.toJSON() },
          });
        }
      };

      pc.ontrack = (e) => {
        if (e.streams && e.streams[0]) {
          e.streams[0].getTracks().forEach((track) => {
            if (!remoteStream.getTracks().some((t) => t.id === track.id)) {
              remoteStream.addTrack(track);
            }
          });
        } else if (!remoteStream.getTracks().some((t) => t.id === e.track.id)) {
          remoteStream.addTrack(e.track);
        }

        const hasLiveVideo = remoteStream
          .getVideoTracks()
          .some((t) => t.readyState === "live");
        setRemoteHasVideo(hasLiveVideo);

        e.track.onended = () => {
          const stillHasVideo = remoteStream
            .getVideoTracks()
            .some((t) => t.readyState === "live");
          setRemoteHasVideo(stillHasVideo);
        };

        syncVideoElements();
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "connected") {
          if (disconnectTimerRef.current) {
            clearTimeout(disconnectTimerRef.current);
            disconnectTimerRef.current = null;
          }
          setStatus("active");
        } else if (pc.connectionState === "disconnected") {
          if (!disconnectTimerRef.current) {
            disconnectTimerRef.current = setTimeout(() => {
              disconnectTimerRef.current = null;
              if (
                pcRef.current === pc &&
                (pc.connectionState === "disconnected" ||
                  pc.connectionState === "failed")
              ) {
                if (typeof pc.restartIce === "function") {
                  pc.restartIce();
                }
              }
            }, 3000);
          }
        } else if (pc.connectionState === "failed") {
          if (typeof pc.restartIce === "function") {
            pc.restartIce();
          }
          if (!disconnectTimerRef.current) {
            disconnectTimerRef.current = setTimeout(() => {
              disconnectTimerRef.current = null;
              if (
                pcRef.current === pc &&
                pc.connectionState === "failed" &&
                statusRef.current !== "idle"
              ) {
                showToast("Conexão da chamada encerrada.");
                cleanupCall();
              }
            }, 10000);
          }
        } else if (pc.connectionState === "closed") {
          if (statusRef.current !== "idle") {
            showToast("Conexão da chamada encerrada.");
            cleanupCall();
          }
        }
      };

      pcRef.current = pc;
      syncVideoElements();
      return pc;
    },
    [cleanupCall, showToast, syncVideoElements]
  );

  const setupRoomChannel = useCallback(
    async (callId: string, isCaller: boolean, currentMode: CallMode) => {
      const channel = supabase.channel(`mimi-call-room-${callId}`, {
        config: { broadcast: { self: false } },
      });

      channel
        .on("broadcast", { event: "call:accept" }, async () => {
          if (!isCaller || statusRef.current !== "ringing") return;
          if (ringTimerRef.current) {
            clearTimeout(ringTimerRef.current);
            ringTimerRef.current = null;
          }
          if (invitePulseRef.current) {
            clearInterval(invitePulseRef.current);
            invitePulseRef.current = null;
          }

          setStatus("connecting");
          const pc = pcRef.current ?? createPeerConnection(channel);
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          await channel.send({
            type: "broadcast",
            event: "webrtc:offer",
            payload: { sdp: offer },
          });
          sendMediaState({
            micMuted: false,
            camEnabled: currentMode === "video",
            screenSharing: currentMode === "screen",
          });
        })
        .on("broadcast", { event: "call:reject" }, () => {
          showToast("Chamada recusada.");
          cleanupCall();
        })
        .on("broadcast", { event: "call:busy" }, () => {
          showToast("O usuário está em outra chamada.");
          cleanupCall();
        })
        .on("broadcast", { event: "call:hangup" }, () => {
          showToast("Chamada encerrada.");
          cleanupCall();
        })
        .on("broadcast", { event: "call:media-state" }, ({ payload }) => {
          const next = payload as PeerMediaState;
          setPeerState(next);
          if (next.camEnabled || next.screenSharing) {
            setRemoteHasVideo(true);
          } else {
            const hasLiveVideo = Boolean(
              remoteStreamRef.current
                ?.getVideoTracks()
                .some((t) => t.readyState === "live" && t.enabled)
            );
            setRemoteHasVideo(hasLiveVideo && (next.camEnabled || next.screenSharing));
          }
        })
        .on("broadcast", { event: "webrtc:offer" }, async ({ payload }) => {
          const { sdp } = payload as { sdp: RTCSessionDescriptionInit };
          const pc = pcRef.current ?? createPeerConnection(channel);
          await pc.setRemoteDescription(new RTCSessionDescription(sdp));
          await flushPendingIce(pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          await channel.send({
            type: "broadcast",
            event: "webrtc:answer",
            payload: { sdp: answer },
          });
        })
        .on("broadcast", { event: "webrtc:answer" }, async ({ payload }) => {
          const { sdp } = payload as { sdp: RTCSessionDescriptionInit };
          const pc = pcRef.current;
          if (!pc) return;
          await pc.setRemoteDescription(new RTCSessionDescription(sdp));
          await flushPendingIce(pc);
        })
        .on("broadcast", { event: "webrtc:ice" }, async ({ payload }) => {
          const { candidate } = payload as { candidate: RTCIceCandidateInit };
          const pc = pcRef.current;
          if (!pc || !pc.remoteDescription) {
            pendingIceRef.current.push(candidate);
            return;
          }
          try {
            await pc.addIceCandidate(new RTCIceCandidate(candidate));
          } catch {
            // Ignore late ICE candidate
          }
        });

      await subscribeChannel(channel);
      roomChannelRef.current = channel;
      return channel;
    },
    [
      cleanupCall,
      createPeerConnection,
      flushPendingIce,
      sendMediaState,
      showToast,
      supabase,
    ]
  );

  // Global incoming call inbox listener
  useEffect(() => {
    if (!profile?.id) return;

    const inbox = supabase.channel(`mimi-call-inbox-${profile.id}`, {
      config: { broadcast: { self: false } },
    });

    inbox
      .on("broadcast", { event: "call:invite" }, ({ payload }) => {
        const invite = payload as CallInvitePayload;
        if (!invite?.callId || !invite.from) return;

        if (callIdRef.current === invite.callId) {
          return;
        }

        if (statusRef.current !== "idle") {
          const busyCh = supabase.channel(`mimi-call-room-${invite.callId}`, {
            config: { broadcast: { self: false } },
          });
          void subscribeChannel(busyCh)
            .then(() =>
              busyCh.send({
                type: "broadcast",
                event: "call:busy",
                payload: {},
              })
            )
            .finally(() => {
              setTimeout(() => void supabase.removeChannel(busyCh), 800);
            });
          return;
        }

        callIdRef.current = invite.callId;
        setPartner(invite.from);
        setMode(invite.mode);
        setStatus("incoming");
        setMinimized(false);

        if (ringTimerRef.current) clearTimeout(ringTimerRef.current);
        ringTimerRef.current = setTimeout(() => {
          if (statusRef.current === "incoming") {
            showToast(`Chamada perdida de @${invite.from.handle}.`);
            cleanupCall();
          }
        }, 45000);
      })
      .subscribe();

    return () => {
      void supabase.removeChannel(inbox);
    };
  }, [profile?.id, supabase, cleanupCall, showToast]);

  const sendInviteToPartner = useCallback(
    async (targetId: string, invite: CallInvitePayload) => {
      const targetInbox = supabase.channel(`mimi-call-inbox-${targetId}`, {
        config: { broadcast: { self: false } },
      });
      try {
        await subscribeChannel(targetInbox);
        await targetInbox.send({
          type: "broadcast",
          event: "call:invite",
          payload: invite,
        });
      } finally {
        setTimeout(() => {
          void supabase.removeChannel(targetInbox);
        }, 600);
      }
    },
    [supabase]
  );

  const hasNativeDisplayMedia = useCallback((): boolean => {
    if (typeof window !== "undefined" && window.MimiAndroid?.isAvailable?.()) {
      return true;
    }
    if (typeof navigator === "undefined") return false;
    const legacyNav = navigator as Navigator & {
      getDisplayMedia?: (options?: DisplayMediaStreamOptions) => Promise<MediaStream>;
    };
    return (
      typeof navigator.mediaDevices?.getDisplayMedia === "function" ||
      typeof legacyNav.getDisplayMedia === "function"
    );
  }, []);

  const requestAndroidBridgeScreenStream = useCallback(async (): Promise<MediaStream> => {
    const bridge = typeof window !== "undefined" ? window.MimiAndroid : undefined;
    if (!bridge?.startScreenShare) {
      throw new Error("NATIVE_DISPLAY_UNAVAILABLE");
    }

    const { port, width, height } = await new Promise<{
      port: number;
      width: number;
      height: number;
    }>((resolve, reject) => {
      const timeout = setTimeout(() => {
        delete window.__mimiNativeScreenReady;
        delete window.__mimiNativeScreenError;
        reject(new Error("Tempo esgotado ao aguardar captura de tela nativa."));
      }, 60000);

      window.__mimiNativeScreenReady = (wsPort, w, h) => {
        clearTimeout(timeout);
        delete window.__mimiNativeScreenReady;
        delete window.__mimiNativeScreenError;
        resolve({ port: wsPort, width: w, height: h });
      };

      window.__mimiNativeScreenError = (msg) => {
        clearTimeout(timeout);
        delete window.__mimiNativeScreenReady;
        delete window.__mimiNativeScreenError;
        reject(new Error(msg || "Captura de tela nativa cancelada."));
      };

      bridge.startScreenShare?.();
    });

    const canvas = document.createElement("canvas");
    canvas.width = Math.max(240, width || 540);
    canvas.height = Math.max(240, height || 960);
    const ctx = canvas.getContext("2d");
    if (!ctx || typeof canvas.captureStream !== "function") {
      bridge.stopScreenShare?.();
      throw new Error("WebView sem suporte a captureStream.");
    }

    ctx.fillStyle = "#140d1a";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const stream = canvas.captureStream(0);
    const videoTrack = stream.getVideoTracks()[0] as
      | (MediaStreamTrack & { requestFrame?: () => void })
      | undefined;
    if (!videoTrack) {
      bridge.stopScreenShare?.();
      throw new Error("Não foi possível iniciar o fluxo da tela.");
    }

    window.__mimiNativeScreenStopped = () => {
      void stopScreenShareRef.current();
    };

    const ws = new WebSocket(`ws://127.0.0.1:${port}`);
    ws.binaryType = "blob";
    nativeScreenWsRef.current = ws;

    let decoding = false;
    let lastDrawnAt = 0;

    ws.onmessage = async (event) => {
      if (decoding || !(event.data instanceof Blob)) return;
      decoding = true;
      try {
        const bitmap = await createImageBitmap(event.data);
        if (
          bitmap.width > 0 &&
          bitmap.height > 0 &&
          (canvas.width !== bitmap.width || canvas.height !== bitmap.height)
        ) {
          canvas.width = bitmap.width;
          canvas.height = bitmap.height;
        }
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        bitmap.close();
        videoTrack.requestFrame?.();
        lastDrawnAt = Date.now();
      } catch {
        // Ignore transient decode failure
      } finally {
        decoding = false;
      }
    };

    ws.onerror = () => {
      void stopScreenShareRef.current();
    };

    if (canvasKeepaliveRef.current) {
      clearInterval(canvasKeepaliveRef.current);
    }
    canvasKeepaliveRef.current = setInterval(() => {
      if (Date.now() - lastDrawnAt >= 240) {
        videoTrack.requestFrame?.();
      }
    }, 250);

    videoTrack.requestFrame?.();
    return stream;
  }, []);

  const requestCleanScreenStream = useCallback(async (): Promise<MediaStream> => {
    if (typeof window !== "undefined" && window.MimiAndroid?.isAvailable?.()) {
      return await requestAndroidBridgeScreenStream();
    }
    const legacyNav = navigator as Navigator & {
      getDisplayMedia?: (options?: DisplayMediaStreamOptions) => Promise<MediaStream>;
    };
    const displayOptions: ExtendedDisplayMediaOptions = {
      video: { frameRate: { ideal: 24, max: 30 } },
      audio: false,
      selfBrowserSurface: "exclude",
      systemAudio: "exclude",
      suppressLocalAudioPlayback: true,
      surfaceSwitching: "include",
    };

    let displayStream: MediaStream;
    if (typeof navigator.mediaDevices?.getDisplayMedia === "function") {
      try {
        displayStream = await navigator.mediaDevices.getDisplayMedia(
          displayOptions
        );
      } catch (err) {
        if (
          err instanceof TypeError ||
          (err instanceof DOMException && err.name === "OverconstrainedError")
        ) {
          try {
            displayStream = await navigator.mediaDevices.getDisplayMedia({
              video: true,
              audio: false,
            });
          } catch {
            displayStream = await navigator.mediaDevices.getDisplayMedia({
              video: true,
            });
          }
        } else {
          throw err;
        }
      }
    } else if (typeof legacyNav.getDisplayMedia === "function") {
      displayStream = await legacyNav.getDisplayMedia({
        video: true,
        audio: false,
      });
    } else {
      throw new Error("NATIVE_DISPLAY_UNAVAILABLE");
    }

    // Guarantee zero site/system audio tracks are retained or sent
    displayStream.getAudioTracks().forEach((track) => {
      track.stop();
      displayStream.removeTrack(track);
    });
    return displayStream;
  }, [requestAndroidBridgeScreenStream]);

  const createImageScreenStream = useCallback(async (file: File): Promise<MediaStream> => {
    const canvas = document.createElement("canvas");
    canvas.width = 1280;
    canvas.height = 720;
    const ctx = canvas.getContext("2d");
    if (!ctx || typeof canvas.captureStream !== "function") {
      throw new Error("Seu navegador não suporta transmissão de imagem na chamada.");
    }

    const imgUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Não foi possível carregar a imagem selecionada."));
        el.src = imgUrl;
      });

      const drawFrame = () => {
        ctx.fillStyle = "#120d18";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        const scale = Math.min(
          canvas.width / Math.max(1, img.naturalWidth),
          canvas.height / Math.max(1, img.naturalHeight),
        );
        const drawW = img.naturalWidth * scale;
        const drawH = img.naturalHeight * scale;
        const dx = (canvas.width - drawW) / 2;
        const dy = (canvas.height - drawH) / 2;
        ctx.drawImage(img, dx, dy, drawW, drawH);
      };

      drawFrame();
      if (canvasKeepaliveRef.current) {
        clearInterval(canvasKeepaliveRef.current);
      }
      let tick = 0;
      canvasKeepaliveRef.current = setInterval(() => {
        tick = (tick + 1) % 2;
        drawFrame();
        ctx.fillStyle = tick === 0 ? "rgba(255,255,255,0.02)" : "rgba(0,0,0,0.02)";
        ctx.fillRect(0, 0, 1, 1);
      }, 350);

      const stream = canvas.captureStream(15);
      const track = stream.getVideoTracks()[0];
      if (!track) {
        throw new Error("Não foi possível iniciar o fluxo da imagem.");
      }
      return stream;
    } finally {
      URL.revokeObjectURL(imgUrl);
    }
  }, []);

  const acquireUserMedia = useCallback(
    async (
      requestedMode: CallMode,
      preferredFacing: "user" | "environment" = "user",
    ): Promise<{ stream: MediaStream; actualMode: CallMode }> => {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Seu navegador não suporta chamadas de áudio e vídeo.");
      }
      const audioConstraints: MediaTrackConstraints = {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      };
      if (requestedMode === "video") {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: audioConstraints,
            video: { facingMode: { ideal: preferredFacing } },
          });
          return { stream, actualMode: "video" };
        } catch (err) {
          if (err instanceof DOMException && err.name === "NotFoundError") {
            const audioOnly = await navigator.mediaDevices.getUserMedia({
              audio: audioConstraints,
              video: false,
            });
            showToast("Câmera não encontrada — iniciando apenas com áudio.");
            return { stream: audioOnly, actualMode: "audio" };
          }
          throw err;
        }
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: audioConstraints,
        video: false,
      });
      return { stream, actualMode: "audio" };
    },
    [showToast]
  );

  const launchCallWithStreams = useCallback(
    async (
      target: DmProfileSummary,
      resolvedMode: CallMode,
      localStream: MediaStream,
      screenStream: MediaStream | null,
      initialFacing: "user" | "environment" = "user",
    ) => {
      localStreamRef.current = localStream;
      if (screenStream) {
        screenStreamRef.current = screenStream;
        const screenTrack = screenStream.getVideoTracks()[0];
        if (screenTrack) {
          screenTrack.onended = () => {
            void stopScreenShareRef.current();
          };
        }
      }

      const callId = crypto.randomUUID();
      callIdRef.current = callId;

      setPartner(target);
      setMode(resolvedMode);
      setFacingMode(initialFacing);
      setCamEnabled(resolvedMode === "video");
      setMicMuted(false);
      setScreenSharing(Boolean(screenStream));
      setStatus("ringing");
      setMinimized(false);

      const room = await setupRoomChannel(callId, true, resolvedMode);
      createPeerConnection(room);

      const invitePayload: CallInvitePayload = {
        callId,
        mode: resolvedMode,
        from: {
          id: profile!.id,
          handle: profile!.handle,
          display_name: profile!.display_name,
          avatar_url: profile!.avatar_url,
        },
      };

      await sendInviteToPartner(target.id, invitePayload);

      invitePulseRef.current = setInterval(() => {
        if (statusRef.current === "ringing") {
          void sendInviteToPartner(target.id, invitePayload);
        }
      }, 3000);

      ringTimerRef.current = setTimeout(() => {
        if (statusRef.current === "ringing") {
          showToast(`@${target.handle} não respondeu à chamada.`);
          if (roomChannelRef.current) {
            void roomChannelRef.current.send({
              type: "broadcast",
              event: "call:hangup",
              payload: {},
            });
          }
          cleanupCall();
        }
      }, 45000);
    },
    [
      cleanupCall,
      createPeerConnection,
      profile,
      sendInviteToPartner,
      setupRoomChannel,
      showToast,
    ],
  );

  const startCall = useCallback(
    async (target: DmProfileSummary, requestedMode: CallMode) => {
      if (!profile) {
        openAuthModal("login");
        return;
      }
      if (statusRef.current !== "idle") {
        showToast("Você já está em uma chamada.");
        return;
      }

      if (requestedMode === "screen" && !hasNativeDisplayMedia()) {
        setPendingShareTarget(target);
        setMobileShareOpen(true);
        return;
      }

      try {
        let preAcquiredScreen: MediaStream | null = null;
        if (requestedMode === "screen") {
          try {
            preAcquiredScreen = await requestCleanScreenStream();
          } catch (err) {
            if (
              err instanceof Error &&
              err.message === "NATIVE_DISPLAY_UNAVAILABLE"
            ) {
              setPendingShareTarget(target);
              setMobileShareOpen(true);
              return;
            }
            throw err;
          }
        }

        const { stream, actualMode } = await acquireUserMedia(
          requestedMode === "screen" ? "audio" : requestedMode,
          "user",
        );
        const resolvedMode: CallMode =
          requestedMode === "screen" ? "screen" : actualMode;

        await launchCallWithStreams(
          target,
          resolvedMode,
          stream,
          preAcquiredScreen,
          "user",
        );
      } catch (err) {
        cleanupCall();
        showToast(describeMediaError(err));
      }
    },
    [
      acquireUserMedia,
      cleanupCall,
      hasNativeDisplayMedia,
      launchCallWithStreams,
      openAuthModal,
      profile,
      requestCleanScreenStream,
      showToast,
    ]
  );

  const acceptIncoming = useCallback(async () => {
    const callId = callIdRef.current;
    if (!callId || statusRef.current !== "incoming") return;

    if (ringTimerRef.current) {
      clearTimeout(ringTimerRef.current);
      ringTimerRef.current = null;
    }

    try {
      const { stream, actualMode } = await acquireUserMedia(
        mode === "video" ? "video" : "audio"
      );
      localStreamRef.current = stream;
      setMode(mode === "screen" ? "screen" : actualMode);
      setCamEnabled(actualMode === "video");
      setMicMuted(false);
      setScreenSharing(false);
      setStatus("connecting");

      const room = await setupRoomChannel(callId, false, actualMode);
      createPeerConnection(room);

      await room.send({
        type: "broadcast",
        event: "call:accept",
        payload: {},
      });
      sendMediaState({
        micMuted: false,
        camEnabled: actualMode === "video",
        screenSharing: false,
      });
    } catch (err) {
      if (roomChannelRef.current) {
        void roomChannelRef.current.send({
          type: "broadcast",
          event: "call:reject",
          payload: {},
        });
      }
      cleanupCall();
      showToast(describeMediaError(err));
    }
  }, [
    acquireUserMedia,
    cleanupCall,
    createPeerConnection,
    mode,
    sendMediaState,
    setupRoomChannel,
    showToast,
  ]);

  const rejectIncoming = useCallback(async () => {
    const callId = callIdRef.current;
    if (callId) {
      const room = supabase.channel(`mimi-call-room-${callId}`, {
        config: { broadcast: { self: false } },
      });
      try {
        await subscribeChannel(room);
        await room.send({
          type: "broadcast",
          event: "call:reject",
          payload: {},
        });
      } finally {
        setTimeout(() => void supabase.removeChannel(room), 500);
      }
    }
    cleanupCall();
  }, [cleanupCall, supabase]);

  const hangUp = useCallback(() => {
    if (statusRef.current === "incoming") {
      void rejectIncoming();
      return;
    }
    if (roomChannelRef.current) {
      void roomChannelRef.current.send({
        type: "broadcast",
        event: "call:hangup",
        payload: {},
      });
    }
    cleanupCall();
  }, [cleanupCall, rejectIncoming]);

  const renegotiate = useCallback(async () => {
    const pc = pcRef.current;
    const room = roomChannelRef.current;
    if (!pc || !room) return;
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await room.send({
      type: "broadcast",
      event: "webrtc:offer",
      payload: { sdp: offer },
    });
  }, []);

  const toggleMic = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextMuted = !micMuted;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setMicMuted(nextMuted);
    sendMediaState({
      micMuted: nextMuted,
      camEnabled,
      screenSharing,
    });
  }, [camEnabled, micMuted, screenSharing, sendMediaState]);

  const stopScreenShareInternal = useCallback(async () => {
    if (canvasKeepaliveRef.current) {
      clearInterval(canvasKeepaliveRef.current);
      canvasKeepaliveRef.current = null;
    }
    if (nativeScreenWsRef.current) {
      try {
        nativeScreenWsRef.current.close();
      } catch {
        // Ignore close error
      }
      nativeScreenWsRef.current = null;
    }
    if (typeof window !== "undefined") {
      delete window.__mimiNativeScreenStopped;
      window.MimiAndroid?.stopScreenShare?.();
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    setScreenSharing(false);

    const pc = pcRef.current;
    const videoSender = pc
      ?.getSenders()
      .find((s) => s.track?.kind === "video");
    const camTrack = localStreamRef.current?.getVideoTracks()[0] ?? null;

    if (videoSender) {
      await videoSender.replaceTrack(camEnabled && camTrack ? camTrack : null);
    }

    syncVideoElements();
    sendMediaState({
      micMuted,
      camEnabled,
      screenSharing: false,
    });
  }, [camEnabled, micMuted, sendMediaState, syncVideoElements]);

  useEffect(() => {
    stopScreenShareRef.current = stopScreenShareInternal;
  }, [stopScreenShareInternal]);

  const toggleCam = useCallback(async () => {
    const pc = pcRef.current;
    const localStream = localStreamRef.current;
    if (!localStream) return;

    const existingTrack = localStream.getVideoTracks()[0];
    if (existingTrack) {
      const nextCam = !camEnabled;
      existingTrack.enabled = nextCam;
      setCamEnabled(nextCam);

      if (!screenSharing && pc) {
        const videoSender = pc
          .getSenders()
          .find((s) => s.track?.kind === "video" || s.track === null);
        if (videoSender) {
          await videoSender.replaceTrack(nextCam ? existingTrack : null);
        }
      }
      sendMediaState({ micMuted, camEnabled: nextCam, screenSharing });
      syncVideoElements();
      return;
    }

    try {
      const camStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facingMode } },
        audio: false,
      });
      const newTrack = camStream.getVideoTracks()[0];
      if (!newTrack) return;
      localStream.addTrack(newTrack);
      setCamEnabled(true);
      setMode("video");

      if (!screenSharing && pc) {
        const existingSender = pc
          .getSenders()
          .find((s) => s.track?.kind === "video");
        if (existingSender) {
          await existingSender.replaceTrack(newTrack);
        } else {
          pc.addTrack(newTrack, localStream);
          await renegotiate();
        }
      }

      sendMediaState({ micMuted, camEnabled: true, screenSharing });
      syncVideoElements();
    } catch (err) {
      showToast(describeMediaError(err));
    }
  }, [
    camEnabled,
    facingMode,
    micMuted,
    renegotiate,
    screenSharing,
    sendMediaState,
    showToast,
    syncVideoElements,
  ]);

  const acquireFlippedVideoTrack = useCallback(
    async (
      targetFacing: "user" | "environment",
      prevDeviceId?: string,
    ): Promise<MediaStreamTrack | null> => {
      try {
        const exactStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { exact: targetFacing } },
          audio: false,
        });
        const exactTrack = exactStream.getVideoTracks()[0];
        if (exactTrack) return exactTrack;
      } catch {
        // Fallback to ideal or explicit device enumeration below
      }

      if (navigator.mediaDevices?.enumerateDevices) {
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const videoInputs = devices.filter((d) => d.kind === "videoinput");
          const alt =
            videoInputs.find((d) => {
              const label = d.label.toLowerCase();
              if (targetFacing === "environment") {
                return (
                  d.deviceId !== prevDeviceId &&
                  (label.includes("back") ||
                    label.includes("rear") ||
                    label.includes("environment") ||
                    label.includes("traseira"))
                );
              }
              return (
                d.deviceId !== prevDeviceId &&
                (label.includes("front") ||
                  label.includes("user") ||
                  label.includes("selfie") ||
                  label.includes("frontal"))
              );
            }) ?? videoInputs.find((d) => d.deviceId && d.deviceId !== prevDeviceId);

          if (alt?.deviceId) {
            const devStream = await navigator.mediaDevices.getUserMedia({
              video: { deviceId: { exact: alt.deviceId } },
              audio: false,
            });
            const devTrack = devStream.getVideoTracks()[0];
            if (devTrack) return devTrack;
          }
        } catch {
          // Ignore and try ideal fallback
        }
      }

      const idealStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: targetFacing } },
        audio: false,
      });
      return idealStream.getVideoTracks()[0] ?? null;
    },
    [],
  );

  const flipCamera = useCallback(async () => {
    const localStream = localStreamRef.current;
    const pc = pcRef.current;
    if (!localStream || !camEnabled) return;

    const prevMode = facingMode;
    const nextMode = prevMode === "user" ? "environment" : "user";
    const oldTracks = localStream.getVideoTracks();
    const prevDeviceId = oldTracks[0]?.getSettings?.().deviceId;

    // Release active mobile camera hardware before opening opposite lens
    oldTracks.forEach((oldTrack) => {
      oldTrack.stop();
      localStream.removeTrack(oldTrack);
    });

    try {
      const nextTrack = await acquireFlippedVideoTrack(nextMode, prevDeviceId);
      if (!nextTrack) {
        throw new Error("Nenhuma câmera alternativa disponível neste dispositivo.");
      }

      localStream.addTrack(nextTrack);
      setFacingMode(nextMode);

      if (!screenSharing && pc) {
        const videoSender = pc
          .getSenders()
          .find((s) => s.track?.kind === "video" || s.track === null);
        if (videoSender) {
          await videoSender.replaceTrack(nextTrack);
        } else {
          pc.addTrack(nextTrack, localStream);
          await renegotiate();
        }
      }
      syncVideoElements();
    } catch (err) {
      // Restore previous lens if flipping failed
      try {
        const fallbackTrack = await acquireFlippedVideoTrack(prevMode);
        if (fallbackTrack) {
          localStream.addTrack(fallbackTrack);
          if (!screenSharing && pc) {
            const videoSender = pc
              .getSenders()
              .find((s) => s.track?.kind === "video" || s.track === null);
            if (videoSender) {
              await videoSender.replaceTrack(fallbackTrack);
            }
          }
          syncVideoElements();
        }
      } catch {
        setCamEnabled(false);
      }
      showToast(describeMediaError(err));
    }
  }, [
    acquireFlippedVideoTrack,
    camEnabled,
    facingMode,
    renegotiate,
    screenSharing,
    showToast,
    syncVideoElements,
  ]);

  const applyScreenStream = useCallback(
    async (displayStream: MediaStream) => {
      const screenTrack = displayStream.getVideoTracks()[0];
      if (!screenTrack) {
        displayStream.getTracks().forEach((t) => t.stop());
        return;
      }

      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      screenStreamRef.current = displayStream;
      setScreenSharing(true);

      const pc = pcRef.current;
      if (pc) {
        const videoSender = pc
          .getSenders()
          .find((s) => s.track?.kind === "video" || s.track === null);
        if (videoSender) {
          await videoSender.replaceTrack(screenTrack);
        } else {
          pc.addTrack(screenTrack, displayStream);
          await renegotiate();
        }
      }

      screenTrack.onended = () => {
        void stopScreenShareRef.current();
      };

      sendMediaState({ micMuted, camEnabled, screenSharing: true });
      syncVideoElements();
    },
    [camEnabled, micMuted, renegotiate, sendMediaState, syncVideoElements],
  );

  const toggleScreenShare = useCallback(async () => {
    if (screenSharing) {
      await stopScreenShareInternal();
      return;
    }

    if (!hasNativeDisplayMedia()) {
      setPendingShareTarget(null);
      setMobileShareOpen(true);
      return;
    }

    try {
      const displayStream = await requestCleanScreenStream();
      await applyScreenStream(displayStream);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      if (
        err instanceof Error &&
        err.message === "NATIVE_DISPLAY_UNAVAILABLE"
      ) {
        setPendingShareTarget(null);
        setMobileShareOpen(true);
        return;
      }
      showToast(describeMediaError(err));
    }
  }, [
    applyScreenStream,
    hasNativeDisplayMedia,
    requestCleanScreenStream,
    screenSharing,
    showToast,
    stopScreenShareInternal,
  ]);

  const handleMobileNativeScreenRetry = useCallback(async () => {
    const target = pendingShareTarget;
    try {
      const displayStream = await requestCleanScreenStream();
      setMobileShareOpen(false);
      setPendingShareTarget(null);

      if (target && statusRef.current === "idle") {
        const { stream } = await acquireUserMedia("audio", "user");
        await launchCallWithStreams(target, "screen", stream, displayStream, "user");
      } else if (statusRef.current !== "idle") {
        await applyScreenStream(displayStream);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      if (
        err instanceof Error &&
        err.message === "NATIVE_DISPLAY_UNAVAILABLE"
      ) {
        showToast(
          "Este navegador mobile bloqueia captura nativa de outros apps (API getDisplayMedia ausente no Android). Use câmera traseira ou print abaixo."
        );
        return;
      }
      showToast(describeMediaError(err));
    }
  }, [
    acquireUserMedia,
    applyScreenStream,
    launchCallWithStreams,
    pendingShareTarget,
    requestCleanScreenStream,
    showToast,
  ]);

  const handleMobileShareImagePick = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (!file) return;

      const target = pendingShareTarget;
      setMobileShareOpen(false);
      setPendingShareTarget(null);

      try {
        const imageStream = await createImageScreenStream(file);
        if (target && statusRef.current === "idle") {
          const { stream } = await acquireUserMedia("audio", "user");
          await launchCallWithStreams(target, "screen", stream, imageStream, "user");
        } else if (statusRef.current !== "idle") {
          await applyScreenStream(imageStream);
        }
      } catch (err) {
        showToast(describeMediaError(err));
      }
    },
    [
      acquireUserMedia,
      applyScreenStream,
      createImageScreenStream,
      launchCallWithStreams,
      pendingShareTarget,
      showToast,
    ],
  );

  const handleMobileRearCameraShare = useCallback(async () => {
    const target = pendingShareTarget;
    setMobileShareOpen(false);
    setPendingShareTarget(null);

    try {
      if (target && statusRef.current === "idle") {
        const { stream, actualMode } = await acquireUserMedia("video", "environment");
        await launchCallWithStreams(target, actualMode, stream, null, "environment");
        return;
      }

      const localStream = localStreamRef.current;
      const pc = pcRef.current;
      if (!localStream || !pc) return;

      if (screenSharing) {
        await stopScreenShareInternal();
      }

      const oldTracks = localStream.getVideoTracks();
      oldTracks.forEach((t) => {
        t.stop();
        localStream.removeTrack(t);
      });

      const rearTrack = await acquireFlippedVideoTrack("environment");
      if (!rearTrack) {
        throw new Error("Câmera traseira indisponível neste dispositivo.");
      }

      localStream.addTrack(rearTrack);
      setFacingMode("environment");
      setCamEnabled(true);
      setMode("video");

      const videoSender = pc
        .getSenders()
        .find((s) => s.track?.kind === "video" || s.track === null);
      if (videoSender) {
        await videoSender.replaceTrack(rearTrack);
      } else {
        pc.addTrack(rearTrack, localStream);
        await renegotiate();
      }

      sendMediaState({ micMuted, camEnabled: true, screenSharing: false });
      syncVideoElements();
    } catch (err) {
      showToast(describeMediaError(err));
    }
  }, [
    acquireFlippedVideoTrack,
    acquireUserMedia,
    launchCallWithStreams,
    micMuted,
    pendingShareTarget,
    renegotiate,
    screenSharing,
    sendMediaState,
    showToast,
    stopScreenShareInternal,
    syncVideoElements,
  ]);

  const showLocalPreview = camEnabled || screenSharing;
  const showRemoteVideo =
    remoteHasVideo || peerState.camEnabled || peerState.screenSharing;

  return (
    <CallContext.Provider
      value={{
        status,
        mode,
        partner,
        startCall,
        hangUp,
      }}
    >
      {children}

      {/* Hidden audio element ensures remote voice stays audible even when minimized */}
      <audio ref={remoteAudioRef} autoPlay playsInline style={{ display: "none" }} />

      {status === "incoming" && partner && (
        <div
          className="call-incoming-banner"
          role="dialog"
          aria-live="assertive"
          aria-label="Chamada recebida"
        >
          <div className="call-incoming-info">
            <img
              className="avatar"
              src={partner.avatar_url || DEFAULT_AVATAR_URL}
              alt={partner.display_name}
            />
            <div>
              <strong>{partner.display_name}</strong>
              <span>
                @{partner.handle} ·{" "}
                {mode === "video"
                  ? "Chamada de vídeo"
                  : mode === "screen"
                  ? "Compartilhamento de tela"
                  : "Chamada de voz"}
              </span>
            </div>
          </div>
          <div className="call-incoming-actions">
            <button
              type="button"
              className="call-ctrl-btn danger"
              onClick={() => void rejectIncoming()}
              aria-label="Recusar chamada"
            >
              <PhoneOffIcon size={16} /> Recusar
            </button>
            <button
              type="button"
              className="call-ctrl-btn accept"
              onClick={() => void acceptIncoming()}
              aria-label="Aceitar chamada"
            >
              {mode === "video" ? <VideoIcon size={16} /> : <PhoneIcon size={16} />}{" "}
              Aceitar
            </button>
          </div>
        </div>
      )}

      {(status === "ringing" ||
        status === "connecting" ||
        status === "active") &&
        partner && (
          <div
            className={`call-overlay ${minimized ? "minimized" : ""} ${
              theaterFullscreen ? "theater-fullscreen" : ""
            }`}
            role="dialog"
            aria-label="Chamada em andamento"
          >
            <div className="call-card" ref={callCardRef}>
              <header className="call-header">
                <div className="call-header-user">
                  <img
                    className="avatar"
                    src={partner.avatar_url || DEFAULT_AVATAR_URL}
                    alt={partner.display_name}
                  />
                  <div>
                    <strong>{partner.display_name}</strong>
                    <span>
                      {status === "ringing"
                        ? "Chamando..."
                        : status === "connecting"
                        ? "Conectando..."
                        : `${formatDuration(elapsedSec)}${
                            peerState.screenSharing
                              ? " · Compartilhando tela"
                              : peerState.micMuted
                              ? " · Sem áudio"
                              : ""
                          }`}
                    </span>
                  </div>
                </div>
                <div className="call-header-btns">
                  {(showRemoteVideo || showLocalPreview) && (
                    <button
                      type="button"
                      className="soft-btn call-head-btn"
                      title="Abrir vídeo ou tela em janela flutuante (PiP) para usar outras abas"
                      onClick={() => void togglePictureInPicture()}
                    >
                      PiP
                    </button>
                  )}
                  <button
                    type="button"
                    className="soft-btn call-head-btn"
                    title={
                      browserFullscreenTarget === "card" || theaterFullscreen
                        ? "Sair da tela cheia"
                        : "Colocar chamada em tela cheia"
                    }
                    aria-label="Tela cheia da chamada"
                    onClick={() => void toggleCallFullscreen()}
                  >
                    {browserFullscreenTarget === "card" || theaterFullscreen ? (
                      <MinimizeIcon size={14} />
                    ) : (
                      <MaximizeIcon size={14} />
                    )}
                    <span>
                      {browserFullscreenTarget === "card" || theaterFullscreen
                        ? "Sair"
                        : "Tela cheia"}
                    </span>
                  </button>
                  {!theaterFullscreen && browserFullscreenTarget !== "card" && (
                    <button
                      type="button"
                      className="soft-btn call-head-btn"
                      title="Manter chamada minimizada em segundo plano"
                      onClick={() => setMinimized((v) => !v)}
                    >
                      {minimized ? "Expandir" : "Segundo plano"}
                    </button>
                  )}
                </div>
              </header>

              {!minimized && (
                <div
                  className="call-stage"
                  ref={callStageRef}
                  onDoubleClick={() => {
                    if (showRemoteVideo) void toggleStageFullscreen();
                  }}
                >
                  <video
                    ref={remoteVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className={`call-remote-video ${
                      showRemoteVideo ? "visible" : ""
                    }`}
                  />

                  {showRemoteVideo && (
                    <button
                      type="button"
                      className="call-stage-fs-btn"
                      title={
                        browserFullscreenTarget === "stage"
                          ? "Sair da tela cheia"
                          : peerState.screenSharing
                          ? "Ver compartilhamento de tela em tela cheia"
                          : "Ver vídeo em tela cheia"
                      }
                      aria-label="Tela cheia do vídeo ou compartilhamento de tela"
                      onClick={() => void toggleStageFullscreen()}
                    >
                      {browserFullscreenTarget === "stage" ? (
                        <MinimizeIcon size={14} />
                      ) : (
                        <MaximizeIcon size={14} />
                      )}
                      <span>
                        {browserFullscreenTarget === "stage"
                          ? "Sair da tela cheia"
                          : peerState.screenSharing
                          ? "Tela cheia (compartilhamento)"
                          : "Tela cheia"}
                      </span>
                    </button>
                  )}

                  {!showRemoteVideo && (
                    <div className="call-voice-avatar">
                      <img
                        className="avatar"
                        src={partner.avatar_url || DEFAULT_AVATAR_URL}
                        alt={partner.display_name}
                      />
                      <p>
                        {status === "active"
                          ? "Chamada de voz conectada"
                          : status === "ringing"
                          ? `Aguardando @${partner.handle}...`
                          : "Estabelecendo conexão..."}
                      </p>
                    </div>
                  )}

                  {showLocalPreview && (
                    <div className="call-pip-wrap">
                      <video
                        ref={localVideoRef}
                        autoPlay
                        muted
                        playsInline
                        className={`call-pip-video ${
                          screenSharing
                            ? "screen"
                            : facingMode === "environment"
                            ? "rear"
                            : ""
                        }`}
                      />
                      {camEnabled && !screenSharing && (
                        <button
                          type="button"
                          className="call-pip-flip-btn"
                          title="Virar câmera (frontal / traseira)"
                          aria-label="Virar câmera"
                          onClick={() => void flipCamera()}
                        >
                          <FlipCameraIcon size={12} />
                        </button>
                      )}
                      <button
                        type="button"
                        className="call-pip-fs-btn"
                        title={
                          screenSharing
                            ? "Ver seu compartilhamento de tela em tela cheia"
                            : "Ver sua câmera em tela cheia"
                        }
                        aria-label="Tela cheia da prévia local"
                        onClick={() => void toggleLocalPreviewFullscreen()}
                      >
                        <MaximizeIcon size={12} />
                      </button>
                      {screenSharing && (
                        <span className="call-pip-badge">Sua tela</span>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="call-controls">
                <button
                  type="button"
                  className={`call-ctrl-btn ${micMuted ? "muted" : ""}`}
                  onClick={toggleMic}
                  title={micMuted ? "Ativar microfone" : "Silenciar microfone"}
                >
                  {micMuted ? <MicOffIcon size={16} /> : <MicIcon size={16} />}
                  <span>{micMuted ? "Mudo" : "Mic"}</span>
                </button>

                <button
                  type="button"
                  className={`call-ctrl-btn ${camEnabled ? "active" : ""}`}
                  onClick={() => void toggleCam()}
                  title={camEnabled ? "Desligar câmera" : "Ligar câmera"}
                >
                  {camEnabled ? (
                    <VideoIcon size={16} />
                  ) : (
                    <VideoOffIcon size={16} />
                  )}
                  <span>Câmera</span>
                </button>

                {camEnabled && !screenSharing && (
                  <button
                    type="button"
                    className="call-ctrl-btn"
                    onClick={() => void flipCamera()}
                    title="Alternar entre câmera frontal e traseira (celular)"
                  >
                    <FlipCameraIcon size={16} />
                    <span>Virar câm.</span>
                  </button>
                )}

                <button
                  type="button"
                  className={`call-ctrl-btn ${screenSharing ? "active" : ""}`}
                  onClick={() => void toggleScreenShare()}
                  disabled={status !== "active"}
                  title={
                    screenSharing
                      ? "Parar compartilhamento de tela"
                      : "Compartilhar tela"
                  }
                >
                  <ScreenShareIcon size={16} />
                  <span>{screenSharing ? "Parar tela" : "Tela"}</span>
                </button>

                <button
                  type="button"
                  className="call-ctrl-btn danger"
                  onClick={hangUp}
                  title="Encerrar chamada"
                >
                  <PhoneOffIcon size={16} />
                  <span>Desligar</span>
                </button>
              </div>
            </div>
          </div>
        )}
      <input
        ref={mobileShareFileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => void handleMobileShareImagePick(e)}
      />

      {mobileShareOpen && (
        <div
          className="modal-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setMobileShareOpen(false);
              setPendingShareTarget(null);
            }
          }}
        >
          <div className="modal call-mobile-share-modal">
            <h2 className="inline-icon-text">
              <ScreenShareIcon size={18} /> Compartilhar tela no celular
            </h2>
            <p>
              Os navegadores de celular (inclusive Chrome e Safari mobile) não
              liberam captura direta de outros aplicativos pelo site. Escolha como
              transmitir agora na chamada:
            </p>
            <div className="call-mobile-share-options">
              <button
                type="button"
                className="primary-btn inline-icon-text"
                onClick={() => void handleMobileNativeScreenRetry()}
              >
                <ScreenShareIcon size={16} /> Compartilhar tela (captura nativa)
              </button>
              <button
                type="button"
                className="soft-btn inline-icon-text"
                onClick={() => void handleMobileRearCameraShare()}
              >
                <FlipCameraIcon size={16} /> Mostrar com câmera traseira
              </button>
              <button
                type="button"
                className="soft-btn inline-icon-text"
                onClick={() => mobileShareFileRef.current?.click()}
              >
                <ImageIcon size={16} /> Transmitir print / imagem na tela
              </button>
              <button
                type="button"
                className="soft-btn"
                onClick={() => {
                  setMobileShareOpen(false);
                  setPendingShareTarget(null);
                }}
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </CallContext.Provider>
  );
}

export function useCall() {
  const ctx = useContext(CallContext);
  if (!ctx) {
    throw new Error("useCall precisa ser usado dentro de CallProvider.");
  }
  return ctx;
}
