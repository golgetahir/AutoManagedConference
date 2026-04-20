import { Emitter } from "./emitter.js";
import type { EventMap } from "./events.js";
import type { GroupedDevices, JoinOptions, JoinResult, WebRTCClientOptions, RoomJoinOptions, PlaySelectiveOptions } from "./types.js";
/**
 * Ant Media Server WebRTC client SDK (v2).
 *
 * This class is the primary entry point you should use in applications. It
 * orchestrates local media (via {@link MediaManager}), signaling (via
 * {@link WebSocketAdaptor}), and peer connections, and exposes a modern,
 * promise-based API with typed events.
 *
 * Guidance:
 * - Prefer using the methods on {@link WebRTCClient} (publish, play, join,
 *   listDevices, selectVideoInput, startScreenShare, sendData, getStats, …).
 * - The lower-level classes {@link WebSocketAdaptor} and {@link MediaManager}
 *   are composed internally. Use them directly only for advanced
 *   customizations (e.g., custom signaling transport, bespoke media capture
 *   flows). For most apps, you should never need to instantiate or call them
 *   yourself.
 *
 * Quick start:
 * ```ts
 * const sdk = new WebRTCClient({ websocketURL, mediaConstraints: { audio: true, video: true }, localVideo });
 * await sdk.join({ role: 'publisher', streamId: 's1' });
 * sdk.on('publish_started', ({ streamId }) => console.log('publishing', streamId));
 * ```
 */
export declare class WebRTCClient extends Emitter<EventMap> {
    static pluginInitMethods: Array<(sdk: WebRTCClient) => void>;
    static register(initMethod: (sdk: WebRTCClient) => void): void;
    /**
     * One-liner session helper. Creates a client, awaits ready, joins, and returns both.
     * Example:
     * ```ts
     * const { client } = await WebRTCClient.createSession({
     *   websocketURL: getWebSocketURL('wss://host:5443/App/websocket'),
     *   role: 'viewer',
     *   streamId: 's1',
     *   remoteVideo,
     *   autoPlay: true,
     * });
     * ```
     */
    static createSession(opts: import("./types.js").WebRTCClientOptions & Pick<import("./types.js").JoinOptions, "role" | "streamId" | "token" | "timeoutMs"> & {
        /** Attempt to play() on the provided media element after join */
        autoPlay?: boolean;
    }): Promise<{
        client: WebRTCClient;
        result: import("./types.js").JoinResult;
    }>;
    private ws?;
    private media;
    private isReady;
    isPlayMode: boolean;
    private onlyDataChannel;
    private peers;
    private log;
    private peerConfig;
    private remoteDescriptionSet;
    private candidateQueue;
    private remoteVideo;
    private candidateTypes;
    private rxChunks;
    private autoReconnect;
    private reconnectConfig;
    private sanitizeDcStrings;
    private activeStreams;
    private reconnectTimers;
    private lastReconnectAt;
    private remoteStreams;
    private audioContext;
    private remoteMeters;
    /**
     * Create a new adaptor instance.
     * @param opts See {@link WebRTCClientOptions}
     */
    constructor(opts: WebRTCClientOptions);
    private notify;
    /**
     * Resolves when underlying signaling is initialized and ready.
     */
    ready(): Promise<void>;
    private createPeer;
    private setupDataChannel;
    private startPublishing;
    private sendTakeConfiguration;
    /**
     * Start publishing local tracks to the server for the given stream.
     * Sends a `publish` command first; upon `start` from server, creates SDP offer.
     *
     * Example:
     * ```ts
     * const sdk = new WebRTCClient({ websocketURL, mediaConstraints: { audio: true, video: true } });
     * await sdk.publish('stream1', 'OPTIONAL_TOKEN');
     * sdk.on('publish_started', ({ streamId }) => console.log('publishing', streamId));
     * ```
     */
    publish(streamId: string, token?: string): Promise<void>;
    /**
     * Start playing the given stream. The server will send an SDP offer that we answer.
     *
     * Example:
     * ```ts
     * const sdk = new WebRTCClient({ websocketURL, isPlayMode: true, remoteVideo });
     * await sdk.play('stream1');
     * sdk.on('play_started', ({ streamId }) => console.log('playing', streamId));
     * ```
     */
    play(streamId: string, token?: string): Promise<void>;
    /**
     * Selective play helper to fetch only specific subtracks and/or default-disable tracks.
     *
     * Example:
     * ```ts
     * await sdk.playSelective({
     *   streamId: 'mainStreamId',
     *   enableTracks: ['camera_user1', 'screen_user2'],
     *   disableTracksByDefault: true,
     * });
     * ```
     */
    playSelective(opts: PlaySelectiveOptions): Promise<void>;
    /**
     * Stop an active stream (publish or play) and close its peer connection.
     */
    stop(streamId: string): void;
    /** Configure reconnect backoff at runtime. */
    configureReconnect(cfg: Partial<{
        backoff: "fixed" | "exp";
        baseMs: number;
        maxMs: number;
        jitter: number;
    }>): void;
    /**
     * High-level one-liner to start a session. Resolves when ICE connects or first track is added.
     *
     * Examples:
     * ```ts
     * // Publish
     * const sdk = new WebRTCClient({ websocketURL, mediaConstraints: { audio: true, video: true } });
     * await sdk.join({ role: 'publisher', streamId: 's1', token: 'OPTIONAL' });
     *
     * // Play
     * const viewer = new WebRTCClient({ websocketURL, isPlayMode: true, remoteVideo });
     * await viewer.join({ role: 'viewer', streamId: 's1' });
     * ```
     */
    join(options: JoinOptions): Promise<JoinResult>;
    /**
     * Enumerate and group available media devices.
     */
    listDevices(): Promise<GroupedDevices>;
    /**
     * Set audio output device (sinkId) for a media element (or local preview by default).
     * If the browser does not support sinkId, an `error` event with code `set_sink_id_unsupported` is emitted.
     */
    setAudioOutput(deviceId: string, element?: HTMLMediaElement | null): Promise<void>;
    /**
     * Switch the active camera. Uses replaceTrack under the hood for ongoing sessions.
     *
     * Examples:
     * ```ts
     * // By deviceId
     * await sdk.selectVideoInput('abcd-device-id');
     *
     * // By facingMode (mobile)
     * await sdk.selectVideoInput({ facingMode: 'environment' });
     * ```
     */
    selectVideoInput(source: string | {
        facingMode: "user" | "environment";
    }): Promise<void>;
    /**
     * Switch the active microphone. Uses replaceTrack under the hood for ongoing sessions.
     *
     * Example:
     * ```ts
     * await sdk.selectAudioInput('mic-device-id');
     * ```
     */
    selectAudioInput(deviceId: string): Promise<void>;
    /** Pause sending local track(s) without renegotiation. */
    pauseTrack(kind: "audio" | "video"): void;
    /** Resume sending local track(s) without renegotiation. */
    resumeTrack(kind: "audio" | "video"): void;
    /**
     * Join a room for conference/multitrack scenarios.
     *
     * Example:
     * ```ts
     * await sdk.joinRoom({ roomId: 'my-room', streamId: 'publisher1' });
     * ```
     */
    joinRoom(opts: RoomJoinOptions): Promise<void>;
    /**
     * Leave a previously joined room.
     *
     * Example:
     * ```ts
     * await sdk.leaveRoom('my-room', 'publisher1');
     * ```
     */
    leaveRoom(roomId: string, streamId?: string): Promise<void>;
    /**
     * Enable/disable a specific track under a main track on the server.
     *
     * Example:
     * ```ts
     * sdk.enableTrack('mainStreamId', 'camera_user3', true);
     * ```
     */
    enableTrack(mainTrackId: string, trackId: string, enabled: boolean): Promise<void>;
    /**
     * Force the stream quality to a given height for ABR scenarios.
     *
     * Example:
     * ```ts
     * sdk.forceStreamQuality('mainStreamId', 720); // or 'auto'
     * ```
     */
    forceStreamQuality(streamId: string, height: number | "auto"): Promise<void>;
    /**
     * Begin screen sharing by replacing the outgoing video track; auto-restores when the share ends.
     *
     * Example:
     * ```ts
     * await sdk.startScreenShare();
     * ```
     */
    startScreenShare(): Promise<void>;
    /**
     * Stop screen sharing and restore the camera track.
     */
    stopScreenShare(): Promise<void>;
    /** Begin screen share with camera overlay (canvas composition). */
    startScreenWithCameraOverlay(): Promise<void>;
    /** Stop screen+camera overlay and restore camera track. */
    stopScreenWithCameraOverlay(): Promise<void>;
    /**
     * Turn off camera hardware: stop local camera track and detach from sender without renegotiation.
     */
    turnOffLocalCamera(): Promise<void>;
    /**
     * Turn on camera hardware: reacquire a camera track if needed and reattach to sender without renegotiation.
     */
    turnOnLocalCamera(): Promise<void>;
    /** Mute local microphone (pause audio track). */
    muteLocalMic(): void;
    /** Unmute local microphone (resume audio track). */
    unmuteLocalMic(): void;
    /**
     * Set outgoing audio volume for the published stream (0..1).
     * This controls what remote peers hear by applying a GainNode to the audio track.
     * @param level Value between 0.0 (mute) and 1.0 (full volume)
     */
    setVolumeLevel(level: number): void;
    /**
     * Enable local audio level metering.
     * Emits sampled RMS levels to the provided callback at the specified interval.
     * @param callback Function receiving a level value (0..1 approx)
     * @param periodMs Sampling interval in milliseconds (default 200ms)
     */
    enableAudioLevelForLocalStream(callback: (level: number) => void, periodMs?: number): Promise<void>;
    /** Disable the local audio level metering started by enableAudioLevelForLocalStream. */
    disableAudioLevelForLocalStream(): void;
    /**
     * Enable speaking detection while muted.
     * Useful to notify users when they are speaking but their mic is muted.
     * @param callback Called with true when level > threshold, else false
     * @param threshold Sensitivity threshold (default 0.1)
     */
    enableAudioLevelWhenMuted(callback: (speaking: boolean) => void, threshold?: number): Promise<void>;
    /** Disable speaking detection started by enableAudioLevelWhenMuted. */
    disableAudioLevelWhenMuted(): void;
    /**
     * Get a snapshot of WebRTC stats for a given stream and emit `updated_stats`.
     *
     * Example:
     * ```ts
     * const stats = await sdk.getStats('s1');
     * if (stats) {
     *   console.log('bytes sent', stats.totalBytesSent);
     * }
     * ```
     */
    getStats(streamId: string): Promise<import("./peer-stats.js").PeerStats | false>;
    /**
     * Periodically poll stats for the given stream and emit `updated_stats`.
     *
     * Example:
     * ```ts
     * sdk.on('updated_stats', (ps) => console.log('stats', ps));
     * sdk.enableStats('s1', 2000);
     * ```
     */
    enableStats(streamId: string, periodMs?: number): void;
    /** Stop periodic stats polling previously enabled by enableStats. */
    disableStats(streamId: string): void;
    /**
     * Send data over the data channel. Strings are sent as-is; ArrayBuffers are chunked with backpressure.
     *
     * Examples:
     * ```ts
     * // Text message
     * sdk.sendData('s1', 'hello world');
     *
     * // Binary (ArrayBuffer)
     * const bytes = new Uint8Array([1,2,3,4]).buffer;
     * await sdk.sendData('s1', bytes);
     *
     * // Listen
     * sdk.on('data_received', ({ streamId, data }) => {
     *   if (typeof data === 'string') console.log('text', data);
     *   else console.log('binary', new Uint8Array(data));
     * });
     * ```
     */
    sendData(streamId: string, data: string | ArrayBuffer): Promise<void>;
    /** Convenience: send JSON over data channel (stringifies safely). */
    sendJSON(streamId: string, obj: unknown): Promise<void>;
    /** Close signaling and all peers; emit closed. */
    close(): void;
    /** Toggle sanitization for incoming data-channel strings at runtime. */
    setSanitizeDataChannelStrings(enabled: boolean): void;
    private reconnectIfRequired;
    private computeNextDelay;
    private tryAgain;
    /** Instruct server to enable/disable a remote video track. */
    toggleVideo(streamId: string, trackId: string, enabled: boolean): void;
    /** Instruct server to enable/disable a remote audio track. */
    toggleAudio(streamId: string, trackId: string, enabled: boolean): void;
    /** Request stream info; listen on 'notification:streamInformation' or stream_information. */
    getStreamInfo(streamId: string): Promise<void>;
    /** Request broadcast object; listen on 'notification:broadcastObject' or broadcast_object. */
    getBroadcastObject(streamId: string): Promise<void>;
    /** Request room info of roomId; optionally include streamId for context. */
    getRoomInfo(roomId: string, streamId?: string): Promise<void>;
    /** Request track list under a main stream. */
    getTracks(streamId: string, token?: string): Promise<void>;
    /** Request subtracks for a main stream with optional paging and role filter. */
    getSubtracks(streamId: string, role?: string, offset?: number, size?: number): Promise<void>;
    /** Request subtrack count for a main stream with optional role/status. */
    getSubtrackCount(streamId: string, role?: string, status?: string): Promise<void>;
    /** Request current subscriber count; listen on subscriber_count. */
    getSubscriberCount(streamId: string): Promise<void>;
    /** Request current subscriber list; listen on subscriber_list. */
    getSubscriberList(streamId: string, offset?: number, size?: number): Promise<void>;
    /** Peer-to-peer messaging helper. */
    peerMessage(streamId: string, definition: string, data: unknown): void;
    /** Register a push notification token with AMS. */
    registerPushNotificationToken(subscriberId: string, authToken: string, pushToken: string, tokenType: "fcm" | "apn"): void;
    /** Send a push notification to specific subscribers. */
    sendPushNotification(subscriberId: string, authToken: string, pushNotificationContent: Record<string, unknown>, subscriberIdsToNotify: string[]): void;
    /** Send a push notification to a topic. */
    sendPushNotificationToTopic(subscriberId: string, authToken: string, pushNotificationContent: Record<string, unknown>, topic: string): void;
    /** Request video track assignments list for a main stream. */
    requestVideoTrackAssignments(streamId: string): Promise<void>;
    /**
     * Assign/unassign a specific video track under a main stream.
     *
     * Example:
     * ```ts
     * // Show only a specific participant's camera
     * sdk.assignVideoTrack('mainStreamId', 'camera_user3', true);
     * // Hide it again
     * sdk.assignVideoTrack('mainStreamId', 'camera_user3', false);
     * ```
     */
    assignVideoTrack(streamId: string, videoTrackId: string, enabled: boolean): void;
    /**
     * Update paginated video track assignments for UI pagination scenarios.
     *
     * Example:
     * ```ts
     * // Fetch next page of assignments (offset 20, size 10)
     * sdk.updateVideoTrackAssignments({ streamId: 'main', offset: 20, size: 10 });
     * ```
     */
    updateVideoTrackAssignments(opts: import("./types.js").UpdateVideoTrackAssignmentsOptions): Promise<void>;
    /**
     * Set the maximum number of video tracks for a main stream (conference pagination).
     *
     * Example:
     * ```ts
     * sdk.setMaxVideoTrackCount('mainStreamId', 9);
     * ```
     */
    setMaxVideoTrackCount(streamId: string, maxTrackCount: number): Promise<void>;
    /**
     * Change outbound video bandwidth (kbps) or 'unlimited' via RTCRtpSender.setParameters.
     *
     * Example:
     * ```ts
     * await sdk.changeBandwidth('s1', 600);     // limit to 600 kbps
     * await sdk.changeBandwidth('s1', 'unlimited');
     * ```
     */
    changeBandwidth(streamId: string, bandwidth: number | "unlimited"): Promise<void>;
    /**
     * Set degradationPreference for the video sender.
     *
     * Example:
     * ```ts
     * await sdk.setDegradationPreference('s1', 'maintain-framerate');
     * ```
     */
    setDegradationPreference(streamId: string, preference: "maintain-framerate" | "maintain-resolution" | "balanced"): Promise<void>;
    /** Update stream metadata on the server side. */
    updateStreamMetaData(streamId: string, metaData: unknown): void;
    private applyLocalTracks;
    /** Measure audio level for remote stream and invoke callback periodically. */
    enableRemoteAudioLevel(streamId: string, callback: (level: number) => void, periodMs?: number): Promise<void>;
    /** Stop remote audio level metering. */
    disableRemoteAudioLevel(streamId: string): void;
}
//# sourceMappingURL=webrtc-client.d.ts.map