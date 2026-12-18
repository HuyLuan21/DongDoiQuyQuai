import { VoiceSignalPayload } from './protocol';

export interface VoiceUiState {
  supported: boolean;
  joined: boolean;
  connecting: boolean;
  muted: boolean;
  deafened: boolean;
  pttEnabled: boolean;
  pttPressed: boolean;
  micAvailable: boolean;
  volume: number;
  error: string | null;
  speakingPeerIds: string[];
  connectedPeerIds: string[];
}

interface VoiceManagerCallbacks {
  onStateChange: (state: VoiceUiState) => void;
  sendVoiceState: (joined: boolean, muted: boolean) => void;
  sendVoiceSignal: (targetPeerId: string, signal: VoiceSignalPayload) => void;
}

interface PeerEntry {
  peerId: string;
  pc: RTCPeerConnection;
  audioEl: HTMLAudioElement;
  polite: boolean;
  makingOffer: boolean;
  ignoreOffer: boolean;
  pendingCandidates: RTCIceCandidateInit[];
  analyser: AnalyserNode | null;
  sourceNode: MediaStreamAudioSourceNode | null;
  lastSpokeAt: number;
  connected: boolean;
}

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
];

const STORAGE_VOICE_VOL = 'ddqq_voice_volume_v1';
const STORAGE_VOICE_PTT = 'ddqq_voice_ptt_v1';
const SPEAK_RMS_THRESHOLD = 0.022;
const SPEAK_HOLD_MS = 240;

function loadSavedVolume(): number {
  try {
    const raw = Number(window.localStorage.getItem(STORAGE_VOICE_VOL));
    if (!Number.isNaN(raw) && raw >= 0 && raw <= 1) return raw;
  } catch {
    // Ignore storage error
  }
  return 0.9;
}

function loadSavedPtt(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_VOICE_PTT) === '1';
  } catch {
    return false;
  }
}

export class VoiceManager {
  private callbacks: VoiceManagerCallbacks;
  private myPeerId: string | null = null;
  private activeRemotePeers: Set<string> = new Set();
  private peers = new Map<string, PeerEntry>();

  private localStream: MediaStream | null = null;
  private audioCtx: AudioContext | null = null;
  private localAnalyser: AnalyserNode | null = null;
  private localSource: MediaStreamAudioSourceNode | null = null;
  private localLastSpokeAt = 0;
  private vadTimer: number | null = null;
  private vadBuffer = new Uint8Array(256);

  private joined = false;
  private connecting = false;
  private userMuted = false;
  private deafened = false;
  private pttEnabled = loadSavedPtt();
  private pttPressed = false;
  private micAvailable = false;
  private volume = loadSavedVolume();
  private error: string | null = null;
  private speakingPeerIds: string[] = [];

  constructor(callbacks: VoiceManagerCallbacks) {
    this.callbacks = callbacks;
  }

  public isSupported(): boolean {
    return typeof window !== 'undefined' && typeof window.RTCPeerConnection !== 'undefined';
  }

  public getEffectiveMuted(): boolean {
    if (!this.micAvailable) return true;
    if (this.deafened) return true;
    if (this.pttEnabled) return !this.pttPressed;
    return this.userMuted;
  }

  public getState(): VoiceUiState {
    const connectedPeerIds: string[] = [];
    for (const [peerId, entry] of this.peers.entries()) {
      if (entry.connected) connectedPeerIds.push(peerId);
    }
    return {
      supported: this.isSupported(),
      joined: this.joined,
      connecting: this.connecting,
      muted: this.getEffectiveMuted(),
      deafened: this.deafened,
      pttEnabled: this.pttEnabled,
      pttPressed: this.pttPressed,
      micAvailable: this.micAvailable,
      volume: this.volume,
      error: this.error,
      speakingPeerIds: this.speakingPeerIds,
      connectedPeerIds,
    };
  }

  private emitState(): void {
    this.callbacks.onStateChange(this.getState());
  }

  private syncLocalTrackEnabled(): void {
    const effectiveMuted = this.getEffectiveMuted();
    if (this.localStream) {
      for (const track of this.localStream.getAudioTracks()) {
        track.enabled = !effectiveMuted;
      }
    }
    if (this.joined) {
      this.callbacks.sendVoiceState(true, effectiveMuted);
    }
    this.emitState();
  }

  private ensureAudioContext(): AudioContext | null {
    try {
      if (!this.audioCtx) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          this.audioCtx = new AudioCtx();
        }
      }
      if (this.audioCtx && this.audioCtx.state === 'suspended') {
        void this.audioCtx.resume().catch(() => {});
      }
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  private attachLocalAnalyser(): void {
    this.detachLocalAnalyser();
    if (!this.localStream) return;
    const ctx = this.ensureAudioContext();
    if (!ctx) return;
    try {
      const source = ctx.createMediaStreamSource(this.localStream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      this.localSource = source;
      this.localAnalyser = analyser;
    } catch {
      // Ignore analyser errors
    }
  }

  private detachLocalAnalyser(): void {
    try {
      this.localSource?.disconnect();
    } catch {
      // Ignore
    }
    this.localSource = null;
    this.localAnalyser = null;
  }

  private computeRms(analyser: AnalyserNode): number {
    if (this.vadBuffer.length < analyser.fftSize) {
      this.vadBuffer = new Uint8Array(analyser.fftSize);
    }
    analyser.getByteTimeDomainData(this.vadBuffer);
    let sumSq = 0;
    const n = analyser.fftSize;
    for (let i = 0; i < n; i++) {
      const v = (this.vadBuffer[i] - 128) / 128;
      sumSq += v * v;
    }
    return Math.sqrt(sumSq / n);
  }

  private startVadLoop(): void {
    if (this.vadTimer !== null) return;
    this.vadTimer = window.setInterval(() => {
      if (!this.joined) return;
      const now = performance.now();
      const nextSpeaking: string[] = [];

      if (this.myPeerId && this.localAnalyser && !this.getEffectiveMuted()) {
        if (this.computeRms(this.localAnalyser) > SPEAK_RMS_THRESHOLD) {
          this.localLastSpokeAt = now;
        }
        if (now - this.localLastSpokeAt < SPEAK_HOLD_MS) {
          nextSpeaking.push(this.myPeerId);
        }
      }

      for (const entry of this.peers.values()) {
        if (entry.analyser && !this.deafened) {
          if (this.computeRms(entry.analyser) > SPEAK_RMS_THRESHOLD) {
            entry.lastSpokeAt = now;
          }
          if (now - entry.lastSpokeAt < SPEAK_HOLD_MS) {
            nextSpeaking.push(entry.peerId);
          }
        }
      }

      nextSpeaking.sort();
      const changed =
        nextSpeaking.length !== this.speakingPeerIds.length ||
        nextSpeaking.some((id, idx) => id !== this.speakingPeerIds[idx]);
      if (changed) {
        this.speakingPeerIds = nextSpeaking;
        this.emitState();
      }
    }, 90);
  }

  private stopVadLoop(): void {
    if (this.vadTimer !== null) {
      window.clearInterval(this.vadTimer);
      this.vadTimer = null;
    }
    this.speakingPeerIds = [];
  }

  public async join(): Promise<void> {
    if (this.joined || this.connecting) return;
    if (!this.isSupported()) {
      this.error = 'Trình duyệt này không hỗ trợ WebRTC Voice Chat.';
      this.emitState();
      return;
    }

    this.connecting = true;
    this.error = null;
    this.emitState();

    this.ensureAudioContext();

    // Try acquiring microphone; fall back gracefully to listen-only if unavailable or blocked
    const hasMediaDevices = Boolean(
      window.isSecureContext && navigator.mediaDevices && navigator.mediaDevices.getUserMedia,
    );

    if (!hasMediaDevices) {
      this.micAvailable = false;
      this.localStream = null;
      this.error =
        'Đang ở chế độ chỉ nghe: trình duyệt cần HTTPS để bật Micro (hãy dùng link từ "Mở link Internet").';
    } else {
      try {
        this.localStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
          video: false,
        });
        this.micAvailable = true;
        this.userMuted = false;
        this.error = null;
      } catch (err) {
        this.micAvailable = false;
        this.localStream = null;
        const name = err instanceof Error ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          this.error = 'Chưa cấp quyền Micro — đang vào chế độ chỉ nghe đồng đội.';
        } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
          this.error = 'Không tìm thấy Micro trên máy — đang vào chế độ chỉ nghe đồng đội.';
        } else {
          this.error = 'Không mở được Micro — đang vào chế độ chỉ nghe đồng đội.';
        }
      }
    }

    this.connecting = false;
    this.joined = true;
    this.pttPressed = false;
    this.attachLocalAnalyser();
    this.startVadLoop();
    this.syncLocalTrackEnabled();
    this.reconcilePeers();
  }

  public leave(notifyServer = true): void {
    const wasJoined = this.joined;
    this.joined = false;
    this.connecting = false;
    this.pttPressed = false;
    this.error = null;

    this.stopVadLoop();
    this.detachLocalAnalyser();

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore
        }
      }
      this.localStream = null;
    }
    this.micAvailable = false;

    for (const peerId of Array.from(this.peers.keys())) {
      this.closePeer(peerId);
    }

    if (wasJoined && notifyServer) {
      this.callbacks.sendVoiceState(false, true);
    }
    this.emitState();
  }

  public toggleMute(): void {
    if (!this.joined) return;
    if (!this.micAvailable) {
      // Retry requesting mic if user clicks unmute while in listen-only mode
      void this.retryMicrophone();
      return;
    }
    if (this.pttEnabled) {
      // Switching off PTT lets user unmute directly
      this.setPttEnabled(false);
      this.userMuted = false;
      this.syncLocalTrackEnabled();
      return;
    }
    this.userMuted = !this.userMuted;
    if (!this.userMuted && this.deafened) {
      this.deafened = false;
      this.applyOutputVolume();
    }
    this.syncLocalTrackEnabled();
  }

  private async retryMicrophone(): Promise<void> {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      this.error =
        'Trình duyệt khóa Micro ở địa chỉ HTTP — hãy mở qua link HTTPS từ "Mở link Internet".';
      this.emitState();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        video: false,
      });
      this.localStream = stream;
      this.micAvailable = true;
      this.userMuted = false;
      this.error = null;
      this.attachLocalAnalyser();
      // Renegotiate existing peers with the new audio track
      for (const entry of this.peers.values()) {
        const audioTrack = stream.getAudioTracks()[0];
        if (!audioTrack) continue;
        const transceiver = entry.pc.getTransceivers()[0];
        if (transceiver) {
          transceiver.direction = 'sendrecv';
          await transceiver.sender.replaceTrack(audioTrack).catch(() => {});
        } else {
          entry.pc.addTrack(audioTrack, stream);
        }
      }
      this.syncLocalTrackEnabled();
    } catch {
      this.error = 'Vẫn chưa được cấp quyền Micro. Hãy kiểm tra cài đặt trình duyệt.';
      this.emitState();
    }
  }

  public toggleDeafen(): void {
    this.deafened = !this.deafened;
    this.applyOutputVolume();
    this.syncLocalTrackEnabled();
  }

  public setPttEnabled(enabled: boolean): void {
    this.pttEnabled = enabled;
    this.pttPressed = false;
    try {
      window.localStorage.setItem(STORAGE_VOICE_PTT, enabled ? '1' : '0');
    } catch {
      // Ignore
    }
    this.syncLocalTrackEnabled();
  }

  public setPttPressed(pressed: boolean): void {
    if (!this.joined || !this.pttEnabled || !this.micAvailable) return;
    if (this.pttPressed === pressed) return;
    this.pttPressed = pressed;
    this.syncLocalTrackEnabled();
  }

  public setVolume(vol: number): void {
    const clamped = Math.max(0, Math.min(1, vol));
    this.volume = clamped;
    try {
      window.localStorage.setItem(STORAGE_VOICE_VOL, String(clamped));
    } catch {
      // Ignore
    }
    this.applyOutputVolume();
    this.emitState();
  }

  public clearError(): void {
    this.error = null;
    this.emitState();
  }

  private applyOutputVolume(): void {
    for (const entry of this.peers.values()) {
      entry.audioEl.muted = this.deafened;
      entry.audioEl.volume = this.deafened ? 0 : this.volume;
    }
  }

  public syncRoomPeers(myPeerId: string | null, voicePeerIds: string[]): void {
    this.myPeerId = myPeerId;
    this.activeRemotePeers = new Set(voicePeerIds.filter((id) => id && id !== myPeerId));
    if (this.joined) {
      this.reconcilePeers();
    }
  }

  private reconcilePeers(): void {
    if (!this.joined || !this.myPeerId) return;

    // Tear down peers who left voice or room
    for (const peerId of Array.from(this.peers.keys())) {
      if (!this.activeRemotePeers.has(peerId)) {
        this.closePeer(peerId);
      }
    }

    // Create connections for active remote voice peers
    for (const remotePeerId of this.activeRemotePeers) {
      if (!this.peers.has(remotePeerId)) {
        this.createPeer(remotePeerId);
      }
    }
  }

  private createPeer(remotePeerId: string): PeerEntry {
    const myPeerId = this.myPeerId ?? '';
    const polite = myPeerId < remotePeerId;
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });

    const audioEl = document.createElement('audio');
    audioEl.autoplay = true;
    audioEl.setAttribute('playsinline', 'true');
    audioEl.muted = this.deafened;
    audioEl.volume = this.deafened ? 0 : this.volume;
    audioEl.style.display = 'none';
    document.body.appendChild(audioEl);

    const entry: PeerEntry = {
      peerId: remotePeerId,
      pc,
      audioEl,
      polite,
      makingOffer: false,
      ignoreOffer: false,
      pendingCandidates: [],
      analyser: null,
      sourceNode: null,
      lastSpokeAt: 0,
      connected: false,
    };
    this.peers.set(remotePeerId, entry);

    if (this.localStream && this.localStream.getAudioTracks().length > 0) {
      for (const track of this.localStream.getAudioTracks()) {
        pc.addTrack(track, this.localStream);
      }
    } else {
      pc.addTransceiver('audio', { direction: 'recvonly' });
    }

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.callbacks.sendVoiceSignal(remotePeerId, {
          kind: 'candidate',
          candidate: event.candidate.toJSON(),
        });
      }
    };

    pc.onnegotiationneeded = async () => {
      // Only the impolite (initiator) peer starts initial offers, or either peer on renegotiation once connected
      if (polite && pc.signalingState === 'stable' && !pc.remoteDescription) {
        return;
      }
      try {
        entry.makingOffer = true;
        await pc.setLocalDescription();
        if (pc.localDescription) {
          this.callbacks.sendVoiceSignal(remotePeerId, {
            kind: 'description',
            description: pc.localDescription.toJSON(),
          });
        }
      } catch {
        // Ignore transient negotiation race
      } finally {
        entry.makingOffer = false;
      }
    };

    pc.ontrack = (event) => {
      const stream = event.streams[0] ?? new MediaStream([event.track]);
      audioEl.srcObject = stream;
      audioEl.muted = this.deafened;
      audioEl.volume = this.deafened ? 0 : this.volume;
      void audioEl.play().catch(() => {});

      const ctx = this.ensureAudioContext();
      if (ctx) {
        try {
          entry.sourceNode?.disconnect();
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);
          entry.sourceNode = source;
          entry.analyser = analyser;
        } catch {
          // Ignore analyser errors
        }
      }
    };

    pc.onconnectionstatechange = () => {
      const isConn = pc.connectionState === 'connected';
      if (entry.connected !== isConn) {
        entry.connected = isConn;
        this.emitState();
      }
      if (pc.connectionState === 'failed') {
        try {
          pc.restartIce();
        } catch {
          // Ignore
        }
      }
    };

    return entry;
  }

  public async handleSignal(fromPeerId: string, signal: VoiceSignalPayload): Promise<void> {
    if (!this.joined || !this.myPeerId || fromPeerId === this.myPeerId) return;

    let entry = this.peers.get(fromPeerId);
    if (!entry) {
      this.activeRemotePeers.add(fromPeerId);
      entry = this.createPeer(fromPeerId);
    }

    const { pc } = entry;

    try {
      if (signal.kind === 'description') {
        const description = signal.description;
        const offerCollision =
          description.type === 'offer' && (entry.makingOffer || pc.signalingState !== 'stable');

        entry.ignoreOffer = !entry.polite && offerCollision;
        if (entry.ignoreOffer) {
          return;
        }

        await pc.setRemoteDescription(description);

        // Flush any ICE candidates received before remoteDescription was ready
        while (entry.pendingCandidates.length > 0) {
          const cand = entry.pendingCandidates.shift();
          if (cand) {
            await pc.addIceCandidate(cand).catch(() => {});
          }
        }

        if (description.type === 'offer') {
          await pc.setLocalDescription();
          if (pc.localDescription) {
            this.callbacks.sendVoiceSignal(fromPeerId, {
              kind: 'description',
              description: pc.localDescription.toJSON(),
            });
          }
        }
      } else if (signal.kind === 'candidate') {
        if (!pc.remoteDescription) {
          entry.pendingCandidates.push(signal.candidate);
        } else {
          try {
            await pc.addIceCandidate(signal.candidate);
          } catch {
            if (!entry.ignoreOffer) {
              // Ignore benign candidate race
            }
          }
        }
      }
    } catch {
      // Ignore transient signaling error during reconnect
    }
  }

  private closePeer(peerId: string): void {
    const entry = this.peers.get(peerId);
    if (!entry) return;
    this.peers.delete(peerId);
    try {
      entry.sourceNode?.disconnect();
    } catch {
      // Ignore
    }
    try {
      entry.pc.onicecandidate = null;
      entry.pc.onnegotiationneeded = null;
      entry.pc.ontrack = null;
      entry.pc.onconnectionstatechange = null;
      entry.pc.close();
    } catch {
      // Ignore
    }
    try {
      entry.audioEl.srcObject = null;
      entry.audioEl.remove();
    } catch {
      // Ignore
    }
  }

  public dispose(): void {
    this.leave(false);
    if (this.audioCtx) {
      void this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }
}
