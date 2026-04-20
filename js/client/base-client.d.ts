import { Logger } from "../utils/logger.js";
import { Emitter } from "../core/emitter.js";
import type { EventMap } from "../core/events.js";
import { MediaManager } from "../core/media-manager.js";
import type { BaseClientOptions, GroupedDevices } from "../core/types.js";
import { WebSocketAdaptor } from "../core/websocket-adaptor.js";
export interface PeerContext {
    pc: RTCPeerConnection;
    dc?: RTCDataChannel;
    videoSender?: RTCRtpSender;
    audioSender?: RTCRtpSender;
    mode?: StreamMode;
}
export type StreamMode = "publish" | "play";
export interface ActiveStreamInfo {
    mode: StreamMode;
    token?: string;
    roomId?: string;
    streamName?: string;
    metaData?: unknown;
    role?: string;
    subscriberId?: string;
    subscriberCode?: string;
    userPublishId?: string;
    enableTracks?: string[];
    disableTracksByDefault?: boolean;
}
interface ChunkState {
    expected: number;
    received: number;
    buffers: Uint8Array[];
}
interface RemoteAudioMeter {
    analyser: AnalyserNode;
    timer: ReturnType<typeof setInterval>;
    data: Uint8Array;
    source: MediaStreamAudioSourceNode;
}
interface ReconnectConfig {
    backoff: "fixed" | "exp";
    baseMs: number;
    maxMs: number;
    jitter: number;
}
/**
 * BaseClient
 *
 * Low-level WebRTC signaling and media management foundation used by higher-level clients
 * (e.g., {@link ConferenceClient}, {@link StreamingClient}).
 *
 * Responsibilities:
 * - Manages WebSocket signaling to Ant Media Server
 * - Creates/maintains per-stream RTCPeerConnections and DataChannels
 * - Applies local media tracks and exposes helpers to control devices and screen share
 * - Emits typed events described by {@link EventMap}
 * - Provides reconnection with backoff and per-stream tracking
 *
 * Consumers typically use concrete subclasses rather than instantiating this class directly.
 */
export declare abstract class BaseClient extends Emitter<EventMap> {
    static pluginInitMethods: Array<(sdk: BaseClient) => void>;
    static register(init: (sdk: BaseClient) => void): void;
    protected ws?: WebSocketAdaptor;
    protected media: MediaManager;
    protected get mediaManager(): MediaManager;
    protected log: Logger;
    protected isReady: boolean;
    protected isPlayMode: boolean;
    protected onlyDataChannel: boolean;
    protected sanitizeDcStrings: boolean;
    protected autoReconnect: boolean;
    protected reconnectConfig: ReconnectConfig;
    protected peers: Map<string, PeerContext>;
    protected peerConfig: RTCConfiguration;
    protected remoteDescriptionSet: Map<string, boolean>;
    protected candidateQueue: Map<string, RTCIceCandidateInit[]>;
    protected remoteVideo: HTMLVideoElement | null;
    protected candidateTypes: Array<"udp" | "tcp">;
    protected rxChunks: Map<number, ChunkState>;
    protected activeStreams: Map<string, ActiveStreamInfo>;
    protected reconnectTimers: Map<string, ReturnType<typeof setTimeout>>;
    protected lastReconnectAt: Map<string, number>;
    protected remoteStreams: Map<string, MediaStream>;
    protected audioContext: AudioContext | null;
    protected remoteMeters: Map<string, RemoteAudioMeter>;
    protected idMapping: Record<string, Record<string, string>>;
    constructor(opts: BaseClientOptions);
    /**
     * Resolves when underlying signaling is initialized and ready.
     */
    ready(): Promise<void>;
    /**
     * Stop an active stream (publish or play) and close its peer connection.
     */
    stop(streamId: string): void;
    /** Configure reconnect backoff at runtime. */
    configureReconnect(cfg: Partial<ReconnectConfig>): void;
    /** Enumerate and group available media devices. */
    listDevices(): Promise<GroupedDevices>;
    setAudioOutput(deviceId: string, element?: HTMLMediaElement | null): Promise<void>;
    selectVideoInput(source: string | {
        facingMode: "user" | "environment";
    }): Promise<void>;
    selectAudioInput(deviceId: string): Promise<void>;
    pauseTrack(kind: "audio" | "video"): void;
    resumeTrack(kind: "audio" | "video"): void;
    startScreenShare(): Promise<void>;
    stopScreenShare(): Promise<void>;
    startScreenWithCameraOverlay(): Promise<void>;
    stopScreenWithCameraOverlay(): Promise<void>;
    turnOffLocalCamera(): Promise<void>;
    turnOnLocalCamera(): Promise<void>;
    muteLocalMic(): void;
    unmuteLocalMic(): void;
    setVolumeLevel(level: number): void;
    enableAudioLevelForLocalStream(callback: (level: number) => void, periodMs?: number): Promise<void>;
    disableAudioLevelForLocalStream(): void;
    enableAudioLevelWhenMuted(callback: (speaking: boolean) => void, threshold?: number): Promise<void>;
    disableAudioLevelWhenMuted(): void;
    getStats(streamId: string): Promise<import("../core/peer-stats.js").PeerStats | false>;
    enableStats(streamId: string, periodMs?: number): void;
    disableStats(streamId: string): void;
    sendData(streamId: string, data: string | ArrayBuffer): Promise<void>;
    sendJSON(streamId: string, obj: unknown): Promise<void>;
    close(): void;
    setSanitizeDataChannelStrings(enabled: boolean): void;
    enableRemoteAudioLevel(streamId: string, callback: (level: number) => void, periodMs?: number): Promise<void>;
    disableRemoteAudioLevel(streamId: string): void;
    /**
     * Called to get the signalling state for a stream.
     * This information can be used for error handling.
     * Check: https://developer.mozilla.org/en-US/docs/Web/API/RTCPeerConnection/connectionState
     * @param {string} streamId : unique id for the stream
     */
    signallingState(streamId: string): RTCSignalingState | null;
    protected abstract restartStream(streamId: string, info: ActiveStreamInfo): void;
    protected trackActiveStream(streamId: string, info: ActiveStreamInfo): void;
    protected clearActiveStream(streamId: string): void;
    protected getActiveStream(streamId: string): ActiveStreamInfo | undefined;
    protected sendCommand(payload: Record<string, unknown>): void;
    protected onInitialized(): void;
    protected onTransportEvent(_info: string, _obj?: unknown): void;
    protected onStartCommand(streamId: string): void;
    protected onRemoteOfferAnswered(streamId: string): void;
    protected onRemoteAnswerApplied(_streamId: string): void;
    protected onNotification(_payload: Record<string, unknown>): void;
    protected createPeer(streamId: string, mode?: StreamMode): RTCPeerConnection;
    protected setupDataChannel(streamId: string, dc: RTCDataChannel): void;
    protected startPublishing(streamId: string): Promise<void>;
    protected sendTakeConfiguration(streamId: string, type: RTCSdpType, sdp: string): void;
    protected applyLocalTracks(): Promise<void>;
    protected takeConfiguration(obj: Record<string, unknown>): void;
    protected takeCandidate(obj: Record<string, unknown>): void;
    private handleTransportEvent;
    private reconnectIfRequired;
    private computeNextDelay;
    private tryAgain;
}
export {};
//# sourceMappingURL=base-client.d.ts.map