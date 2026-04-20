import { BaseClient } from "./base-client.js";
/**
 * StreamingClient
 *
 * High-level SDK for simple publish/play scenarios (single-track). It wraps the base signaling
 * and media operations, providing convenience helpers like {@link createSession} and bandwidth
 * controls without the multitrack room semantics of {@link ConferenceClient}.
 */
export class StreamingClient extends BaseClient {
    /**
     * Register a plugin initializer to be invoked once the client is initialized.
     */
    static register(initMethod) {
        BaseClient.register(initMethod);
    }
    onInitialized() {
        this.sendCommand({ command: "getIceServerConfig" });
    }
    /**
     * Create a client, wait for readiness, and immediately join as publisher/player.
     * Optionally attempts to autoplay the provided `remoteVideo` element.
     */
    static async createSession(opts) {
        const client = new StreamingClient(opts);
        await client.ready();
        const result = await client.join({
            role: opts.role,
            streamId: opts.streamId,
            token: opts.token,
            timeoutMs: opts.timeoutMs,
        });
        if (opts.autoPlay && opts.remoteVideo) {
            try {
                await opts.remoteVideo.play();
            }
            catch {
                // ignore autoplay errors (gesture required)
            }
        }
        return { client, result };
    }
    constructor(opts) {
        super(opts);
    }
    /**
     * Publish a simple single-track stream.
     */
    async publish(streamId, token) {
        await this.ready();
        this.log.info("publish %s", streamId);
        this.trackActiveStream(streamId, { mode: "publish", token });
        const stream = this.media.getLocalStream();
        const hasVideo = this.onlyDataChannel ? false : !!stream && stream.getVideoTracks().length > 0;
        const hasAudio = this.onlyDataChannel ? false : !!stream && stream.getAudioTracks().length > 0;
        this.sendCommand({
            command: "publish",
            streamId,
            token: token ?? "",
            video: hasVideo,
            audio: hasAudio,
        });
    }
    /**
     * Play a simple single-track stream.
     */
    async play(streamId, token) {
        await this.ready();
        this.log.info("play %s", streamId);
        this.trackActiveStream(streamId, { mode: "play", token });
        const pc = this.createPeer(streamId, "play");
        pc.ondatachannel = ev => this.setupDataChannel(streamId, ev.channel);
        this.sendCommand({
            command: "play",
            streamId,
            token: token ?? "",
            room: "",
            trackList: [],
            subscriberId: "",
            subscriberCode: "",
            viewerInfo: "",
            role: "",
            userPublishId: "",
        });
    }
    /**
     * Play selectively with optional track filtering (roomId-enabled servers only).
     */
    async playSelective(opts) {
        await this.ready();
        this.log.info("playSelective %s", opts.streamId);
        this.trackActiveStream(opts.streamId, { mode: "play", token: opts.token });
        const pc = this.createPeer(opts.streamId);
        pc.ondatachannel = ev => this.setupDataChannel(opts.streamId, ev.channel);
        this.sendCommand({
            command: "play",
            streamId: opts.streamId,
            token: opts.token ?? "",
            room: opts.roomId ?? "",
            trackList: opts.enableTracks ?? [],
            subscriberId: opts.subscriberId ?? "",
            subscriberCode: opts.subscriberCode ?? "",
            viewerInfo: opts.metaData ?? "",
            role: opts.role ?? "",
            userPublishId: "",
            disableTracksByDefault: opts.disableTracksByDefault ?? false,
        });
    }
    /**
     * Stop the active stream and close its peer connection.
     */
    stop(streamId) {
        super.stop(streamId);
    }
    /**
     * Join helper that resolves on ICE connectivity or first track received.
     */
    async join(options) {
        await this.ready();
        const timeout = options.timeoutMs ?? 15000;
        return await new Promise((resolve, reject) => {
            const to = setTimeout(() => reject(new Error("join_timeout")), timeout);
            const cleanup = () => {
                clearTimeout(to);
                this.off("ice_connection_state_changed", onIce);
                this.off("play_started", onPlayStarted);
                this.off("publish_started", onPublishStarted);
                this.off("error", onErr);
            };
            const onIce = (payload) => {
                if (payload.streamId === options.streamId &&
                    (payload.state === "connected" || payload.state === "completed")) {
                    cleanup();
                    resolve({
                        streamId: options.streamId,
                        state: payload.state,
                    });
                }
            };
            const onPlayStarted = (payload) => {
                cleanup();
                resolve({ streamId: payload.streamId, state: "track_added" });
            };
            const onPublishStarted = (payload) => {
                cleanup();
                resolve({ streamId: payload.streamId, state: "track_added" });
            };
            const onErr = (_payload) => {
                cleanup();
                reject(new Error("join_failed"));
            };
            this.on("ice_connection_state_changed", onIce);
            this.on("play_started", onPlayStarted);
            this.on("publish_started", onPublishStarted);
            this.on("error", onErr);
            if (options.role === "publisher") {
                void this.publish(options.streamId, options.token).catch(onErr);
            }
            else {
                void this.play(options.streamId, options.token).catch(onErr);
            }
        });
    }
    /**
     * Force a specific ABR height (or `auto`) for the viewer.
     */
    async forceStreamQuality(streamId, height) {
        await this.ready();
        this.sendCommand({
            command: "forceStreamQuality",
            streamId,
            streamHeight: height === "auto" ? "auto" : height,
        });
    }
    /**
     * Change sender max bitrate (kbps). Use `"unlimited"` to remove cap.
     */
    async changeBandwidth(streamId, bandwidth) {
        const ctx = this.peers.get(streamId);
        if (!ctx)
            return;
        const sender = ctx.videoSender || ctx.pc.getSenders().find(s => s.track?.kind === "video");
        if (!sender)
            return;
        const params = sender.getParameters();
        params.encodings = params.encodings || [{}];
        if (bandwidth === "unlimited") {
            delete params.encodings[0].maxBitrate;
        }
        else {
            params.encodings[0].maxBitrate = bandwidth * 1000;
        }
        try {
            await sender.setParameters(params);
        }
        catch (e) {
            this.log.warn("setParameters(maxBitrate) failed", e);
        }
    }
    /**
     * Set WebRTC `degradationPreference` for the video sender.
     */
    async setDegradationPreference(streamId, preference) {
        const ctx = this.peers.get(streamId);
        if (!ctx)
            return;
        const sender = ctx.videoSender || ctx.pc.getSenders().find(s => s.track?.kind === "video");
        if (!sender)
            return;
        const params = sender.getParameters();
        try {
            params.degradationPreference = preference;
            await sender.setParameters(params);
            this.log.info("Degradation Preference set to %s", preference);
        }
        catch (e) {
            this.log.warn("setParameters(degradationPreference) failed", e);
        }
    }
    /**
     * Toggle video server-side.
     */
    toggleVideo(streamId, trackId, enabled) {
        this.sendCommand({ command: "toggleVideo", streamId, trackId, enabled });
    }
    /**
     * Toggle audio server-side.
     */
    toggleAudio(streamId, trackId, enabled) {
        this.sendCommand({ command: "toggleAudio", streamId, trackId, enabled });
    }
    /**
     * Request stream info for a specific stream.
     */
    async getStreamInfo(streamId) {
        await this.ready();
        this.sendCommand({ command: "getStreamInfo", streamId });
    }
    /**
     * Request broadcast object for a stream.
     */
    async getBroadcastObject(streamId) {
        await this.ready();
        this.sendCommand({ command: "getBroadcastObject", streamId });
    }
    /**
     * Request subscriber count for a stream.
     */
    async getSubscriberCount(streamId) {
        await this.ready();
        this.sendCommand({ command: "getSubscriberCount", streamId });
    }
    /**
     * Request paginated subscriber list for a stream.
     */
    async getSubscriberList(streamId, offset = 0, size = 50) {
        await this.ready();
        this.sendCommand({ command: "getSubscribers", streamId, offset, size });
    }
    /**
     * Send a peer message in peer-to-peer mode.
     */
    peerMessage(streamId, definition, data) {
        this.sendCommand({ command: "peerMessageCommand", streamId, definition, data });
    }
    /**
     * Register a push notification token to Ant Media Server.
     */
    registerPushNotificationToken(subscriberId, authToken, pushToken, tokenType) {
        this.sendCommand({
            command: "registerPushNotificationToken",
            subscriberId,
            token: authToken,
            pnsRegistrationToken: pushToken,
            pnsType: tokenType,
        });
    }
    /**
     * Send push notification to users.
     */
    sendPushNotification(subscriberId, authToken, pushNotificationContent, subscriberIdsToNotify) {
        if (typeof pushNotificationContent !== "object") {
            throw new Error("pushNotificationContent must be an object");
        }
        if (!Array.isArray(subscriberIdsToNotify)) {
            throw new Error("subscriberIdsToNotify must be an array");
        }
        this.sendCommand({
            command: "sendPushNotification",
            subscriberId,
            token: authToken,
            pushNotificationContent,
            subscriberIdsToNotify,
        });
    }
    /**
     * Send push notification to a topic.
     */
    sendPushNotificationToTopic(subscriberId, authToken, pushNotificationContent, topic) {
        if (typeof pushNotificationContent !== "object") {
            throw new Error("pushNotificationContent must be an object");
        }
        this.sendCommand({
            command: "sendPushNotification",
            subscriberId,
            token: authToken,
            pushNotificationContent,
            topic,
        });
    }
    /**
     * Update metadata for a stream.
     */
    updateStreamMetaData(streamId, metaData) {
        this.sendCommand({ command: "updateStreamMetaData", streamId, metaData });
    }
    /** @internal */
    restartStream(streamId, info) {
        if (info.mode === "publish") {
            this.log.info("Re-publish attempt for %s", streamId);
            void this.publish(streamId, info.token).catch(e => this.log.warn("republish failed", e));
        }
        else {
            this.log.info("Re-play attempt for %s", streamId);
            void this.play(streamId, info.token).catch(e => this.log.warn("replay failed", e));
        }
    }
}
