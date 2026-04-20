import { Logger } from "../utils/logger.js";
import { Emitter } from "../core/emitter.js";
import { MediaManager } from "../core/media-manager.js";
import { WebSocketAdaptor } from "../core/websocket-adaptor.js";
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
export class BaseClient extends Emitter {
    static register(init) {
        BaseClient.pluginInitMethods.push(init);
    }
    get mediaManager() {
        return this.media;
    }
    constructor(opts) {
        super();
        this.isReady = false;
        this.reconnectConfig = {
            backoff: "exp",
            baseMs: 500,
            maxMs: 8000,
            jitter: 0.2,
        };
        this.peers = new Map();
        this.peerConfig = {
            iceServers: [{ urls: "stun:stun1.l.google.com:19302" }],
        };
        this.remoteDescriptionSet = new Map();
        this.candidateQueue = new Map();
        this.candidateTypes = ["udp", "tcp"];
        this.rxChunks = new Map();
        this.activeStreams = new Map();
        this.reconnectTimers = new Map();
        this.lastReconnectAt = new Map();
        this.remoteStreams = new Map();
        this.audioContext = null;
        this.remoteMeters = new Map();
        this.idMapping = Object.create(null);
        this.isPlayMode = !!opts.isPlayMode;
        this.onlyDataChannel = !!opts.onlyDataChannel;
        this.sanitizeDcStrings = !!opts.sanitizeDataChannelStrings;
        this.autoReconnect = opts.autoReconnect ?? true;
        this.remoteVideo = opts.remoteVideo ?? null;
        this.log = new Logger(opts.debug ? "debug" : "info");
        if (opts.reconnectConfig) {
            this.reconnectConfig = {
                backoff: opts.reconnectConfig.backoff ?? this.reconnectConfig.backoff,
                baseMs: opts.reconnectConfig.baseMs ?? this.reconnectConfig.baseMs,
                maxMs: opts.reconnectConfig.maxMs ?? this.reconnectConfig.maxMs,
                jitter: opts.reconnectConfig.jitter ?? this.reconnectConfig.jitter,
            };
        }
        this.media =
            opts.mediaManager ??
                new MediaManager({ mediaConstraints: opts.mediaConstraints, localVideo: opts.localVideo });
        this.media.on("devices_updated", g => this.emit("devices_updated", g));
        this.media.on("local_tracks_changed", () => {
            void this.applyLocalTracks();
        });
        if (!this.isPlayMode && !this.onlyDataChannel) {
            this.media.initLocalStream().catch(() => {
                this.emit("error", { error: "getUserMediaIsNotAllowed" });
            });
        }
        if (opts.websocketURL || opts.httpEndpointUrl) {
            this.ws = new WebSocketAdaptor({
                websocketURL: opts.websocketURL,
                httpEndpointUrl: opts.httpEndpointUrl,
                httpEndpointAccessToken: opts.httpEndpointAccessToken,
                endpointTimeoutMs: opts.endpointTimeoutMs,
                webrtcadaptor: {
                    notifyEventListeners: (info, obj) => this.handleTransportEvent(info, obj),
                },
                debug: opts.debug,
            });
        }
    }
    /**
     * Resolves when underlying signaling is initialized and ready.
     */
    async ready() {
        if (this.isReady)
            return;
        await new Promise(resolve => {
            this.once("initialized", () => resolve());
        });
    }
    /**
     * Stop an active stream (publish or play) and close its peer connection.
     */
    stop(streamId) {
        const ctx = this.peers.get(streamId);
        const active = this.activeStreams.get(streamId);
        const mode = (ctx && ctx.mode) || (active && active.mode);
        if (ctx) {
            try {
                ctx.pc.close();
            }
            catch (e) {
                this.log.warn("pc.close failed", e);
            }
            this.peers.delete(streamId);
        }
        this.clearActiveStream(streamId);
        if (this.ws) {
            this.sendCommand({ command: "stop", streamId });
        }
        if (mode === "publish") {
            this.emit("publish_finished", { streamId });
        }
        else if (mode === "play") {
            this.emit("play_finished", { streamId });
        }
        else {
            // fallback: emit both to preserve backward behavior when mode is unknown
            this.emit("publish_finished", { streamId });
            this.emit("play_finished", { streamId });
        }
    }
    /** Configure reconnect backoff at runtime. */
    configureReconnect(cfg) {
        this.reconnectConfig = { ...this.reconnectConfig, ...cfg };
    }
    /** Enumerate and group available media devices. */
    async listDevices() {
        return this.media.listDevices();
    }
    async setAudioOutput(deviceId, element) {
        await this.media.setAudioOutput(deviceId, element);
    }
    async selectVideoInput(source) {
        await this.media.selectVideoInput(source);
        await this.applyLocalTracks();
    }
    async selectAudioInput(deviceId) {
        await this.media.selectAudioInput(deviceId);
        await this.applyLocalTracks();
    }
    pauseTrack(kind) {
        this.media.pauseLocalTrack(kind);
    }
    resumeTrack(kind) {
        this.media.resumeLocalTrack(kind);
    }
    async startScreenShare() {
        await this.media.startScreenShare();
        await this.applyLocalTracks();
    }
    async stopScreenShare() {
        await this.media.stopScreenShare();
        await this.applyLocalTracks();
    }
    async startScreenWithCameraOverlay() {
        await this.media.startScreenWithCameraOverlay();
        await this.applyLocalTracks();
    }
    async stopScreenWithCameraOverlay() {
        await this.media.stopScreenWithCameraOverlay();
        await this.applyLocalTracks();
    }
    async turnOffLocalCamera() {
        this.media.turnOffLocalCamera();
        for (const ctx of this.peers.values()) {
            const primary = ctx.videoSender;
            const sender = primary ?? ctx.pc.getSenders().find(s => s.track?.kind === "video");
            if (!sender)
                continue;
            try {
                const stream = this.media.getLocalStream();
                const blackTrack = stream?.getVideoTracks()[0] ?? null;
                await sender.replaceTrack(blackTrack);
            }
            catch (e) {
                this.log.warn("replaceTrack(black) failed", e);
            }
        }
    }
    async turnOnLocalCamera() {
        await this.media.turnOnLocalCamera();
        await this.applyLocalTracks();
    }
    muteLocalMic() {
        this.media.muteLocalMic();
    }
    unmuteLocalMic() {
        this.media.unmuteLocalMic();
    }
    setVolumeLevel(level) {
        this.media.setVolumeLevel(level);
    }
    async enableAudioLevelForLocalStream(callback, periodMs = 200) {
        await this.media.enableAudioLevelForLocalStream(callback, periodMs);
    }
    disableAudioLevelForLocalStream() {
        this.media.disableAudioLevelForLocalStream();
    }
    async enableAudioLevelWhenMuted(callback, threshold = 0.1) {
        await this.media.enableAudioLevelWhenMuted(callback, threshold);
    }
    disableAudioLevelWhenMuted() {
        this.media.disableAudioLevelWhenMuted();
    }
    async getStats(streamId) {
        const ctx = this.peers.get(streamId);
        if (!ctx)
            return false;
        try {
            const stats = await ctx.pc.getStats();
            const ps = new (await import("../core/peer-stats.js")).PeerStats(streamId);
            let bytesSent = 0;
            let bytesRecv = 0;
            let now = 0;
            stats.forEach(r => {
                if (r.type === "outbound-rtp") {
                    bytesSent += r.bytesSent || 0;
                    if (r.packetsSent) {
                        if (r.kind === "audio")
                            ps.audioPacketsSent = r.packetsSent;
                        if (r.kind === "video") {
                            ps.videoPacketsSent = r.packetsSent;
                            ps.frameWidth = r.frameWidth ?? ps.frameWidth;
                            ps.frameHeight = r.frameHeight ?? ps.frameHeight;
                            if (r.framesEncoded != null)
                                ps.framesEncoded = r.framesEncoded;
                        }
                    }
                    now = r.timestamp || now;
                }
                else if (r.type === "inbound-rtp") {
                    bytesRecv += r.bytesReceived || 0;
                    if (r.packetsReceived) {
                        if (r.kind === "audio")
                            ps.audioPacketsReceived = r.packetsReceived;
                        if (r.kind === "video")
                            ps.videoPacketsReceived = r.packetsReceived;
                    }
                    now = r.timestamp || now;
                }
                else if (r.type === "remote-inbound-rtp") {
                    if (r.kind === "audio") {
                        if (r.packetsLost != null)
                            ps.audioPacketsLost = r.packetsLost;
                        if (r.roundTripTime != null)
                            ps.audioRoundTripTime = r.roundTripTime;
                        if (r.jitter != null)
                            ps.audioJitter = r.jitter;
                    }
                    else if (r.kind === "video") {
                        if (r.packetsLost != null)
                            ps.videoPacketsLost = r.packetsLost;
                        if (r.roundTripTime != null)
                            ps.videoRoundTripTime = r.roundTripTime;
                        if (r.jitter != null)
                            ps.videoJitter = r.jitter;
                    }
                }
                else if (r.type === "track") {
                    if (r.kind === "video") {
                        if (r.frameWidth != null)
                            ps.frameWidth = r.frameWidth;
                        if (r.frameHeight != null)
                            ps.frameHeight = r.frameHeight;
                        if (r.framesDecoded != null)
                            ps.framesDecoded = r.framesDecoded;
                        if (r.framesDropped != null)
                            ps.framesDropped = r.framesDropped;
                        if (r.framesReceived != null)
                            ps.framesReceived = r.framesReceived;
                    }
                }
                else if (r.type === "candidate-pair" && r.state === "succeeded") {
                    if (r.availableOutgoingBitrate != null) {
                        ps.availableOutgoingBitrateKbps =
                            r.availableOutgoingBitrate / 1000;
                    }
                    if (r.currentRoundTripTime != null) {
                        ps.currentRoundTripTime = r
                            .currentRoundTripTime;
                    }
                }
            });
            ps.totalBytesSent = bytesSent;
            ps.totalBytesReceived = bytesRecv;
            ps.currentTimestamp = now;
            this.emit("updated_stats", ps);
            return ps;
        }
        catch {
            return false;
        }
    }
    enableStats(streamId, periodMs = 5000) {
        const key = `__stats_${streamId}`;
        if (this[key])
            return;
        this[key] = setInterval(() => {
            void this.getStats(streamId);
        }, periodMs);
    }
    disableStats(streamId) {
        const key = `__stats_${streamId}`;
        const timer = this[key];
        if (timer) {
            clearInterval(timer);
            delete this[key];
        }
    }
    async sendData(streamId, data) {
        const ctx = this.peers.get(streamId);
        if (!ctx || !ctx.dc) {
            this.log.warn("sendData: data channel not available for %s", streamId);
            throw new Error("data_channel_not_available");
        }
        const dc = ctx.dc;
        if (typeof data === "string") {
            dc.send(data);
            return;
        }
        const CHUNK_SIZE = 16000;
        const binary = data;
        const length = binary.byteLength;
        const token = Math.floor(Math.random() * 999999) | 0;
        const header = new Int32Array(2);
        header[0] = token;
        header[1] = length;
        dc.send(header);
        let sent = 0;
        dc.bufferedAmountLowThreshold = 1 << 20;
        while (sent < length) {
            const size = Math.min(length - sent, CHUNK_SIZE);
            const buffer = new Uint8Array(size + 4);
            const tokenArray = new Int32Array(1);
            tokenArray[0] = token;
            buffer.set(new Uint8Array(tokenArray.buffer, 0, 4), 0);
            const chunk = new Uint8Array(binary, sent, size);
            buffer.set(chunk, 4);
            if (dc.bufferedAmount > dc.bufferedAmountLowThreshold) {
                await new Promise(resolve => {
                    const onlow = () => {
                        dc.removeEventListener("bufferedamountlow", onlow);
                        resolve();
                    };
                    dc.addEventListener("bufferedamountlow", onlow, { once: true });
                });
            }
            dc.send(buffer);
            sent += size;
        }
    }
    async sendJSON(streamId, obj) {
        const text = JSON.stringify(obj);
        await this.sendData(streamId, text);
    }
    close() {
        for (const streamId of Array.from(this.peers.keys())) {
            this.stop(streamId);
        }
        try {
            this.ws?.close();
        }
        catch (e) {
            this.log.warn("ws close failed", e);
        }
        this.emit("closed", undefined);
    }
    setSanitizeDataChannelStrings(enabled) {
        this.sanitizeDcStrings = !!enabled;
    }
    async enableRemoteAudioLevel(streamId, callback, periodMs = 200) {
        const stream = this.remoteStreams.get(streamId) ??
            this.remoteVideo?.srcObject ??
            null;
        if (!stream)
            return;
        if (!this.audioContext)
            this.audioContext = new AudioContext();
        const ctx = this.audioContext;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        if (this.remoteMeters.has(streamId))
            this.disableRemoteAudioLevel(streamId);
        const timer = setInterval(() => {
            analyser.getByteTimeDomainData(data);
            let sum = 0;
            for (let i = 0; i < data.length; i++) {
                const v = (data[i] - 128) / 128;
                sum += v * v;
            }
            const rms = Math.sqrt(sum / data.length);
            try {
                callback(rms);
            }
            catch (e) {
                this.log.warn("remote audio level callback failed", e);
            }
        }, periodMs);
        this.remoteMeters.set(streamId, { analyser, timer, data, source });
    }
    disableRemoteAudioLevel(streamId) {
        const meter = this.remoteMeters.get(streamId);
        if (!meter)
            return;
        clearInterval(meter.timer);
        try {
            meter.source.disconnect();
        }
        catch (e) {
            this.log.warn("remote audio source disconnect failed", e);
        }
        try {
            meter.analyser.disconnect();
        }
        catch (e) {
            this.log.warn("remote audio analyser disconnect failed", e);
        }
        this.remoteMeters.delete(streamId);
    }
    /**
     * Called to get the signalling state for a stream.
     * This information can be used for error handling.
     * Check: https://developer.mozilla.org/en-US/docs/Web/API/RTCPeerConnection/connectionState
     * @param {string} streamId : unique id for the stream
     */
    signallingState(streamId) {
        return this.peers.get(streamId)?.pc.signalingState ?? null;
    }
    trackActiveStream(streamId, info) {
        this.activeStreams.set(streamId, info);
    }
    clearActiveStream(streamId) {
        this.activeStreams.delete(streamId);
    }
    getActiveStream(streamId) {
        return this.activeStreams.get(streamId);
    }
    sendCommand(payload) {
        if (!this.ws)
            return;
        this.ws.send(JSON.stringify(payload));
    }
    onInitialized() {
        // subclasses can extend; default no-op
    }
    onTransportEvent(_info, _obj) {
        // subclasses override as needed
    }
    onStartCommand(streamId) {
        void this.startPublishing(streamId);
    }
    onRemoteOfferAnswered(streamId) {
        this.emit("play_started", { streamId });
    }
    onRemoteAnswerApplied(_streamId) {
        // subclasses may override
    }
    onNotification(_payload) {
        // subclasses may override
    }
    createPeer(streamId, mode = "publish") {
        const existingCtx = this.peers.get(streamId);
        if (existingCtx && existingCtx.pc) {
            existingCtx.mode = mode;
            this.peers.set(streamId, existingCtx);
            return existingCtx.pc;
        }
        const pc = new RTCPeerConnection(this.peerConfig);
        pc.onicecandidate = ev => {
            if (ev.candidate && this.ws) {
                const cand = ev.candidate.candidate ?? "";
                const protocolSupported = this.candidateTypes.some(p => cand.toLowerCase().includes(p));
                if (!protocolSupported && cand !== "") {
                    this.log.debug("Skipping candidate due to protocol filter: %s", cand);
                    return;
                }
                const msg = {
                    command: "takeCandidate",
                    streamId,
                    label: ev.candidate.sdpMLineIndex ?? 0,
                    id: ev.candidate.sdpMid,
                    candidate: ev.candidate.candidate,
                };
                this.sendCommand(msg);
            }
        };
        pc.oniceconnectionstatechange = () => {
            this.log.info("ice state %s %s", streamId, pc.iceConnectionState);
            this.emit("ice_connection_state_changed", { state: pc.iceConnectionState, streamId });
            if (!this.autoReconnect)
                return;
            if (!this.activeStreams.has(streamId))
                return;
            const state = pc.iceConnectionState;
            if (state === "failed" || state === "closed") {
                this.reconnectIfRequired(streamId, 0, false);
            }
            else if (state === "disconnected") {
                this.reconnectIfRequired(streamId, 3000, false);
            }
        };
        pc.ontrack = (event) => {
            this.log.debug("ontrack %s", streamId);
            const stream = event.streams[0];
            if (this.remoteVideo && this.remoteVideo.srcObject !== stream) {
                this.remoteVideo.srcObject = stream;
            }
            if (stream)
                this.remoteStreams.set(streamId, stream);
            const mid = event.transceiver && event.transceiver.mid;
            const mapping = this.idMapping[streamId] || {};
            const mappedId = typeof mid === "string" ? mapping[mid] : undefined;
            const trackId = mappedId || event.track.id;
            const payload = { stream, track: event.track, streamId, trackId };
            this.emit("newTrackAvailable", payload);
            this.emit("newStreamAvailable", payload);
        };
        const existing = this.peers.get(streamId) ?? { pc };
        existing.pc = pc;
        existing.mode = mode;
        this.peers.set(streamId, existing);
        return pc;
    }
    setupDataChannel(streamId, dc) {
        const ctx = this.peers.get(streamId);
        if (ctx)
            ctx.dc = dc;
        try {
            dc.binaryType = "arraybuffer";
        }
        catch (e) {
            this.log.warn("setting binaryType failed", e);
        }
        dc.onerror = error => {
            this.log.warn("data channel error", error);
            if (dc.readyState !== "closed") {
                this.emit("error", { error: "data_channel_error", message: error });
            }
        };
        dc.onopen = () => {
            this.log.debug("data channel opened %s", streamId);
            this.emit("data_channel_opened", { streamId });
        };
        dc.onclose = () => {
            this.log.debug("data channel closed %s", streamId);
            this.emit("data_channel_closed", { streamId });
        };
        dc.onmessage = event => {
            const raw = event.data;
            const processBuffer = (u8) => {
                if (u8.byteLength === 8) {
                    const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
                    const token = view.getInt32(0, true);
                    const total = view.getInt32(4, true);
                    this.rxChunks.set(token, { expected: total, received: 0, buffers: [] });
                    return;
                }
                if (u8.byteLength >= 4) {
                    const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
                    const token = view.getInt32(0, true);
                    const dataPart = u8.subarray(4);
                    const st = this.rxChunks.get(token);
                    if (!st) {
                        this.emit("data_received", {
                            streamId,
                            data: u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength),
                        });
                        return;
                    }
                    st.buffers.push(dataPart);
                    st.received += dataPart.byteLength;
                    if (st.received >= st.expected) {
                        const full = new Uint8Array(st.expected);
                        let offset = 0;
                        for (const b of st.buffers) {
                            full.set(b, offset);
                            offset += b.byteLength;
                        }
                        this.rxChunks.delete(token);
                        this.emit("data_received", { streamId, data: full.buffer });
                    }
                    return;
                }
                this.emit("data_received", {
                    streamId,
                    data: u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength),
                });
            };
            if (typeof raw === "string") {
                const text = this.sanitizeDcStrings ? raw.replace(/</g, "&lt;").replace(/>/g, "&gt;") : raw;
                this.emit("data_received", { streamId, data: text });
                return;
            }
            if (typeof Blob !== "undefined" && raw instanceof Blob) {
                raw
                    .arrayBuffer()
                    .then(ab => processBuffer(new Uint8Array(ab)))
                    .catch(() => {
                    this.emit("error", { error: "data_channel_blob_parse_failed", message: raw });
                });
                return;
            }
            if (raw instanceof ArrayBuffer) {
                processBuffer(new Uint8Array(raw));
                return;
            }
            if (ArrayBuffer.isView(raw)) {
                const view = raw;
                processBuffer(new Uint8Array(view.buffer, view.byteOffset, view.byteLength));
                return;
            }
            this.emit("data_received", { streamId, data: raw });
        };
    }
    async startPublishing(streamId) {
        const pc = this.peers.get(streamId)?.pc ?? this.createPeer(streamId);
        const stream = this.media.getLocalStream();
        if (!stream && !this.onlyDataChannel)
            throw new Error("no_local_stream");
        if (!this.onlyDataChannel && pc.getSenders().length === 0 && stream) {
            for (const track of stream.getTracks()) {
                const sender = pc.addTrack(track, stream);
                if (track.kind === "video")
                    this.peers.get(streamId).videoSender = sender;
                if (track.kind === "audio")
                    this.peers.get(streamId).audioSender = sender;
            }
        }
        else {
            const ctx = this.peers.get(streamId);
            if (ctx) {
                const senders = pc.getSenders();
                ctx.videoSender = ctx.videoSender || senders.find(s => s.track?.kind === "video");
                ctx.audioSender = ctx.audioSender || senders.find(s => s.track?.kind === "audio");
            }
        }
        try {
            const dc = pc.createDataChannel
                ? pc.createDataChannel(streamId, { ordered: true })
                : undefined;
            if (dc)
                this.setupDataChannel(streamId, dc);
        }
        catch (e) {
            this.log.warn("createDataChannel not supported", e);
        }
        const offer = await pc.createOffer({ offerToReceiveAudio: false, offerToReceiveVideo: false });
        await pc.setLocalDescription(offer);
        this.sendTakeConfiguration(streamId, offer.type, offer.sdp ?? "");
    }
    sendTakeConfiguration(streamId, type, sdp) {
        const msg = { command: "takeConfiguration", streamId, type, sdp };
        this.sendCommand(msg);
        if (type === "offer") {
            this.emit("publish_started", { streamId });
        }
    }
    async applyLocalTracks() {
        const stream = this.media.getLocalStream();
        if (!stream)
            return;
        for (const ctx of this.peers.values()) {
            const senders = ctx.pc.getSenders();
            const videoTracks = stream.getVideoTracks();
            for (const track of videoTracks) {
                let sender = (track.kind === "video" ? ctx.videoSender : ctx.audioSender) ||
                    senders.find(s => s.track && s.track.kind === track.kind);
                if (sender && sender.replaceTrack) {
                    try {
                        await sender.replaceTrack(track);
                        if (track.kind === "video")
                            ctx.videoSender = sender;
                        if (track.kind === "audio")
                            ctx.audioSender = sender;
                    }
                    catch (e) {
                        this.log.warn("replaceTrack failed", e);
                    }
                }
                else {
                    try {
                        sender = ctx.pc.addTrack(track, stream);
                        if (track.kind === "video")
                            ctx.videoSender = sender;
                        if (track.kind === "audio")
                            ctx.audioSender = sender;
                    }
                    catch (e) {
                        this.log.warn("addTrack failed", e);
                    }
                }
            }
            const audioTracks = stream.getAudioTracks();
            for (const track of audioTracks) {
                let sender = ctx.audioSender || senders.find(s => s.track && s.track.kind === "audio");
                if (sender && sender.replaceTrack) {
                    try {
                        await sender.replaceTrack(track);
                        ctx.audioSender = sender;
                    }
                    catch (e) {
                        this.log.warn("replaceTrack failed", e);
                    }
                }
                else {
                    try {
                        sender = ctx.pc.addTrack(track, stream);
                        ctx.audioSender = sender;
                    }
                    catch (e) {
                        this.log.warn("addTrack failed", e);
                    }
                }
            }
        }
    }
    takeConfiguration(obj) {
        const payload = obj;
        const { streamId, sdp, type } = payload;
        this.log.debug("takeConfiguration %s %s", streamId, type);
        const mapping = payload.idMapping || payload.streamTrackIds;
        if (mapping) {
            this.idMapping[streamId] = mapping;
        }
        if (type === "answer") {
            const ctx = this.peers.get(streamId);
            if (ctx) {
                ctx.pc.setRemoteDescription(new RTCSessionDescription({ type, sdp })).then(() => {
                    this.remoteDescriptionSet.set(streamId, true);
                    const queued = this.candidateQueue.get(streamId) ?? [];
                    queued.forEach(c => ctx.pc.addIceCandidate(new RTCIceCandidate(c)));
                    this.candidateQueue.set(streamId, []);
                    this.onRemoteAnswerApplied(streamId);
                });
            }
        }
        else if (type === "offer") {
            const pc = this.createPeer(streamId, "play");
            // Set up data channel for play mode like the original WebRTCAdaptor
            pc.ondatachannel = ev => {
                this.setupDataChannel(streamId, ev.channel);
            };
            pc.setRemoteDescription(new RTCSessionDescription({ type, sdp }))
                .then(async () => {
                const answer = await pc.createAnswer();
                await pc.setLocalDescription(answer);
                this.sendTakeConfiguration(streamId, answer.type, answer.sdp ?? "");
                this.remoteDescriptionSet.set(streamId, true);
                const queued = this.candidateQueue.get(streamId) ?? [];
                queued.forEach(c => pc.addIceCandidate(new RTCIceCandidate(c)));
                this.candidateQueue.set(streamId, []);
                this.onRemoteOfferAnswered(streamId);
            })
                .catch(e => this.log.warn("setRemoteDescription failed", e));
        }
    }
    takeCandidate(obj) {
        const { streamId, label, id, candidate } = obj;
        this.log.debug("takeCandidate %s", streamId);
        const ice = { sdpMLineIndex: label ?? undefined, sdpMid: id, candidate };
        const ctx = this.peers.get(streamId);
        if (ctx) {
            if (this.remoteDescriptionSet.get(streamId)) {
                ctx.pc
                    .addIceCandidate(new RTCIceCandidate(ice))
                    .catch(e => this.log.warn("addIceCandidate failed", e));
            }
            else {
                const q = this.candidateQueue.get(streamId) ?? [];
                q.push(ice);
                this.candidateQueue.set(streamId, q);
            }
        }
    }
    handleTransportEvent(info, obj) {
        if (info === "initialized") {
            this.isReady = true;
            this.log.info("adaptor initialized");
            for (const init of BaseClient.pluginInitMethods) {
                try {
                    init(this);
                }
                catch (e) {
                    this.log.warn("plugin init failed", e);
                }
            }
            this.onInitialized();
            this.emit("initialized", undefined);
            return;
        }
        else if (info === "start") {
            const { streamId } = obj;
            this.log.debug("start received for %s", streamId);
            this.onStartCommand(streamId);
        }
        else if (info === "takeConfiguration") {
            this.takeConfiguration(obj);
        }
        else if (info === "takeCandidate") {
            this.takeCandidate(obj);
        }
        else if (info === "iceServerConfig") {
            const cfg = obj;
            if (cfg.stunServerUri) {
                if (cfg.stunServerUri.startsWith("turn:")) {
                    this.peerConfig.iceServers = [
                        { urls: "stun:stun1.l.google.com:19302" },
                        {
                            urls: cfg.stunServerUri,
                            username: cfg.turnServerUsername ?? "",
                            credential: cfg.turnServerCredential ?? "",
                        },
                    ];
                }
                else if (cfg.stunServerUri.startsWith("stun:")) {
                    this.peerConfig.iceServers = [{ urls: cfg.stunServerUri }];
                }
                this.log.info("updated ice servers");
            }
        }
        else if (info === "stop") {
            const { streamId } = obj;
            this.log.info("stop received for %s", streamId);
            this.stop(streamId);
        }
        else if (info === "notification") {
            const payload = obj;
            const def = payload.definition || "";
            const streamId = payload.streamId || "";
            if (def === "publish_started")
                this.emit("publish_started", { streamId });
            if (def === "publish_finished")
                this.emit("publish_finished", { streamId });
            if (def === "play_started")
                this.emit("play_started", { streamId });
            if (def === "play_finished")
                this.emit("play_finished", { streamId });
            if (def === "subscriberCount")
                this.emit("subscriber_count", obj);
            if (def === "subscriberList")
                this.emit("subscriber_list", obj);
            if (def === "roomInformation")
                this.emit("room_information", obj);
            if (def === "broadcastObject")
                this.emit("broadcast_object", obj);
            if (def === "videoTrackAssignmentList")
                this.emit("video_track_assignments", obj);
            if (def === "streamInformation")
                this.emit("stream_information", obj);
            if (def === "trackList")
                this.emit("track_list", obj);
            if (def === "subtrackList")
                this.emit("subtrack_list", obj);
            if (def === "subtrackCount")
                this.emit("subtrack_count", obj);
            if (def === "joinedTheRoom")
                this.emit("room_joined", obj);
            if (def === "leavedTheRoom")
                this.emit("room_left", obj);
            if (def)
                this.emit(`notification:${def}`, obj);
            this.onNotification(payload);
        }
        else if (info === "closed") {
            this.emit("closed", obj);
            return;
        }
        else if (info === "server_will_stop") {
            this.emit("server_will_stop", obj);
            return;
        }
        this.onTransportEvent(info, obj);
        this.emit(info, obj);
    }
    reconnectIfRequired(streamId, delayMs = 3000, forceReconnect = false) {
        if (!this.autoReconnect)
            return;
        if (!this.activeStreams.has(streamId))
            return;
        if (delayMs <= 0)
            delayMs = this.reconnectConfig.baseMs;
        if (this.reconnectTimers.has(streamId))
            return;
        const now = Date.now();
        const last = this.lastReconnectAt.get(streamId) ?? 0;
        if (!forceReconnect && now - last < 1000) {
            delayMs = Math.max(delayMs, 1000);
        }
        const mode = this.activeStreams.get(streamId)?.mode;
        if (mode === "publish") {
            this.emit("reconnection_attempt_for_publisher", { streamId });
        }
        else if (mode === "play") {
            this.emit("reconnection_attempt_for_player", { streamId });
        }
        const nextDelay = this.computeNextDelay(delayMs);
        const timer = setTimeout(() => {
            this.reconnectTimers.delete(streamId);
            this.tryAgain(streamId, forceReconnect);
        }, nextDelay);
        this.reconnectTimers.set(streamId, timer);
    }
    computeNextDelay(lastDelay) {
        const { backoff, baseMs, maxMs, jitter } = this.reconnectConfig;
        let next = backoff === "exp"
            ? Math.min(maxMs, Math.max(baseMs, lastDelay * 2))
            : Math.min(maxMs, baseMs);
        if (jitter > 0) {
            const rand = 1 + (Math.random() * 2 - 1) * jitter;
            next = Math.max(0, Math.floor(next * rand));
        }
        return next;
    }
    tryAgain(streamId, forceReconnect) {
        const active = this.activeStreams.get(streamId);
        if (!active)
            return;
        this.lastReconnectAt.set(streamId, Date.now());
        if (forceReconnect) {
            this.log.info("Force reconnect requested for %s", streamId);
        }
        try {
            this.stop(streamId);
        }
        catch (e) {
            this.log.warn("stop during reconnect failed", e);
        }
        setTimeout(() => {
            this.restartStream(streamId, active);
        }, 500);
    }
}
BaseClient.pluginInitMethods = [];
