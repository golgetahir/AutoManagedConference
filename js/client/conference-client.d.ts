import type { ConferenceClientOptions, ConferencePlayOptions, ConferencePublishOptions, JoinOptions, JoinResult, PlaySelectiveOptions, RoomJoinOptions, UpdateVideoTrackAssignmentsOptions } from "../core/types.js";
import { BaseClient, type ActiveStreamInfo } from "./base-client.js";
/**
 * ConferenceClient
 *
 * High-level SDK for Ant Media multitrack conferences. It publishes a participant stream as a
 * subtrack of a room (main track) and plays the room with all (or selected) subtracks over a
 * single RTCPeerConnection. It also exposes helpers for track assignment/pagination and room
 * information queries.
 *
 * Typical usage:
 * 1. Optionally publish your local stream as a subtrack of a room using {@link publish}.
 * 2. Play the room using {@link play} to receive other participants' subtracks.
 * 3. Listen to `newTrackAvailable` events to attach incoming tracks to media elements.
 */
export declare class ConferenceClient extends BaseClient {
    private currentRoom?;
    private currentPublishId?;
    static register(initMethod: (sdk: ConferenceClient) => void): void;
    /**
     * Create a ConferenceClient.
     * @param opts Client options including signaling endpoints and media constraints.
     */
    constructor(opts: ConferenceClientOptions);
    protected onInitialized(): void;
    /**
     * Publish a participant stream as a subtrack of the given room.
     * @param opts Options including `streamId` (your publish id) and `roomId` (main track id).
     *             `metaData` may include user state (e.g., camera/mic status) as JSON.
     */
    publish(opts: ConferencePublishOptions): Promise<void>;
    /**
     * Play a room (main track). Server responds with an SDP offer containing the enabled subtracks.
     * The client answers and emits `newTrackAvailable` for each incoming media track.
     * @param opts Options including `streamId` (room id to use on the PC) and `roomId` (room).
     */
    play(opts: ConferencePlayOptions): Promise<void>;
    /**
     * Start a selective play session with optional `enableTracks` and `disableTracksByDefault`.
     * This is useful for rendering a subset of participants.
     */
    playSelective(opts: PlaySelectiveOptions): Promise<void>;
    /**
     * Join helper that resolves when ICE is `connected/completed` or the first media track arrives.
     * Publishes or plays depending on `options.role`.
     */
    join(options: JoinOptions): Promise<JoinResult>;
    /**
     * Legacy room-join command. For multitrack conferencing, prefer {@link publish} + {@link play}.
     */
    joinRoom(opts: RoomJoinOptions): Promise<void>;
    /**
     * Leave the room (server side). This will also close all peer connections for this client.
     */
    leaveRoom(roomId: string, streamId?: string): Promise<void>;
    /**
     * Enable/disable a specific subtrack under a room (server forwards media when enabled).
     */
    enableTrack(mainTrackId: string, trackId: string, enabled: boolean): Promise<void>;
    /**
     * Request list of track ids under a main track.
     */
    getTracks(streamId: string, token?: string): Promise<void>;
    /**
     * Request paginated subtracks for a given main track, optionally filtered by `role`.
     */
    getSubtracks(streamId: string, role?: string, offset?: number, size?: number): Promise<void>;
    /**
     * Request subtrack count for a main track, filterable by role and status.
     */
    getSubtrackCount(streamId: string, role?: string, status?: string): Promise<void>;
    /**
     * Request current video track assignment list (useful for pagination/slot assignments).
     */
    requestVideoTrackAssignments(streamId: string): Promise<void>;
    /**
     * Update pagination window for video track assignments.
     */
    updateVideoTrackAssignments(opts: UpdateVideoTrackAssignmentsOptions): Promise<void>;
    /**
     * Set the maximum number of video tracks the server should forward for the room.
     */
    setMaxVideoTrackCount(streamId: string, maxTrackCount: number): Promise<void>;
    /**
     * Force a specific ABR height for the current viewer session (or `auto`).
     */
    forceStreamQuality(streamId: string, height: number | "auto"): Promise<void>;
    /**
     * Toggle a video track server-side.
     */
    toggleVideo(streamId: string, trackId: string, enabled: boolean): void;
    /**
     * Toggle an audio track server-side.
     */
    toggleAudio(streamId: string, trackId: string, enabled: boolean): void;
    /**
     * Request legacy room information (ids and names of streams in the room).
     */
    getRoomInfo(roomId: string, streamId?: string): Promise<void>;
    /**
     * Request stream information for a specific stream.
     */
    getStreamInfo(streamId: string): Promise<void>;
    /**
     * Request broadcast object for a main track or subtrack (includes metadata and relations).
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
     * Send a peer message to another participant in a peer-to-peer session.
     */
    peerMessage(streamId: string, definition: string, data: unknown): void;
    registerPushNotificationToken(subscriberId: string, authToken: string, pushToken: string, tokenType: "fcm" | "apn"): void;
    sendPushNotification(subscriberId: string, authToken: string, pushNotificationContent: Record<string, unknown>, subscriberIdsToNotify: string[]): void;
    sendPushNotificationToTopic(subscriberId: string, authToken: string, pushNotificationContent: Record<string, unknown>, topic: string): void;
    /**
     * Update the metadata (free-form JSON/text) for a specific stream.
     */
    updateStreamMetaData(streamId: string, metaData: unknown): void;
    protected onTransportEvent(info: string, obj?: unknown): void;
    protected restartStream(streamId: string, info: ActiveStreamInfo): void;
}
//# sourceMappingURL=conference-client.d.ts.map