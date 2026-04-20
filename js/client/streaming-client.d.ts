import { BaseClient, type ActiveStreamInfo } from "./base-client.js";
import type { JoinOptions, JoinResult, PlaySelectiveOptions, StreamingClientOptions } from "../core/types.js";
/**
 * StreamingClient
 *
 * High-level SDK for simple publish/play scenarios (single-track). It wraps the base signaling
 * and media operations, providing convenience helpers like {@link createSession} and bandwidth
 * controls without the multitrack room semantics of {@link ConferenceClient}.
 */
export declare class StreamingClient extends BaseClient {
    /**
     * Register a plugin initializer to be invoked once the client is initialized.
     */
    static register(initMethod: (sdk: StreamingClient) => void): void;
    protected onInitialized(): void;
    /**
     * Create a client, wait for readiness, and immediately join as publisher/player.
     * Optionally attempts to autoplay the provided `remoteVideo` element.
     */
    static createSession(opts: StreamingClientOptions & Pick<JoinOptions, "role" | "streamId" | "token" | "timeoutMs"> & {
        autoPlay?: boolean;
    }): Promise<{
        client: StreamingClient;
        result: JoinResult;
    }>;
    constructor(opts: StreamingClientOptions);
    /**
     * Publish a simple single-track stream.
     */
    publish(streamId: string, token?: string): Promise<void>;
    /**
     * Play a simple single-track stream.
     */
    play(streamId: string, token?: string): Promise<void>;
    /**
     * Play selectively with optional track filtering (roomId-enabled servers only).
     */
    playSelective(opts: PlaySelectiveOptions): Promise<void>;
    /**
     * Stop the active stream and close its peer connection.
     */
    stop(streamId: string): void;
    /**
     * Join helper that resolves on ICE connectivity or first track received.
     */
    join(options: JoinOptions): Promise<JoinResult>;
    /**
     * Force a specific ABR height (or `auto`) for the viewer.
     */
    forceStreamQuality(streamId: string, height: number | "auto"): Promise<void>;
    /**
     * Change sender max bitrate (kbps). Use `"unlimited"` to remove cap.
     */
    changeBandwidth(streamId: string, bandwidth: number | "unlimited"): Promise<void>;
    /**
     * Set WebRTC `degradationPreference` for the video sender.
     */
    setDegradationPreference(streamId: string, preference: "maintain-framerate" | "maintain-resolution" | "balanced"): Promise<void>;
    /**
     * Toggle video server-side.
     */
    toggleVideo(streamId: string, trackId: string, enabled: boolean): void;
    /**
     * Toggle audio server-side.
     */
    toggleAudio(streamId: string, trackId: string, enabled: boolean): void;
    /**
     * Request stream info for a specific stream.
     */
    getStreamInfo(streamId: string): Promise<void>;
    /**
     * Request broadcast object for a stream.
     */
    getBroadcastObject(streamId: string): Promise<void>;
    /**
     * Request subscriber count for a stream.
     */
    getSubscriberCount(streamId: string): Promise<void>;
    /**
     * Request paginated subscriber list for a stream.
     */
    getSubscriberList(streamId: string, offset?: number, size?: number): Promise<void>;
    /**
     * Send a peer message in peer-to-peer mode.
     */
    peerMessage(streamId: string, definition: string, data: unknown): void;
    /**
     * Register a push notification token to Ant Media Server.
     */
    registerPushNotificationToken(subscriberId: string, authToken: string, pushToken: string, tokenType: "fcm" | "apn"): void;
    /**
     * Send push notification to users.
     */
    sendPushNotification(subscriberId: string, authToken: string, pushNotificationContent: Record<string, unknown>, subscriberIdsToNotify: string[]): void;
    /**
     * Send push notification to a topic.
     */
    sendPushNotificationToTopic(subscriberId: string, authToken: string, pushNotificationContent: Record<string, unknown>, topic: string): void;
    /**
     * Update metadata for a stream.
     */
    updateStreamMetaData(streamId: string, metaData: unknown): void;
    /** @internal */
    protected restartStream(streamId: string, info: ActiveStreamInfo): void;
}
//# sourceMappingURL=streaming-client.d.ts.map