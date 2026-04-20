import type { GroupedDevices } from "./types.js";
import { Emitter } from "./emitter.js";
import type { EventMap } from "./events.js";
export interface MediaManagerOptions {
    mediaConstraints?: MediaStreamConstraints;
    localVideo?: HTMLVideoElement | null;
    debug?: boolean;
}
/**
 * Manages local media acquisition and device switching.
 */
export declare class MediaManager extends Emitter<EventMap> {
    private localStream;
    private localVideo;
    private constraints;
    private screenVideoTrack;
    private screenShareAudioTrack;
    private cameraOverlayTrack;
    private overlayTimer;
    private selectedVideoInputId;
    private selectedAudioInputId;
    private selectedAudioOutputId;
    private defaultDeviceListenerInstalled;
    private cameraDisabled;
    private dummyCanvas;
    private blackVideoTrack;
    private blackFrameTimer;
    private replacementStream;
    /**
     * @param opts Media constraints and optional local preview element.
     */
    constructor(opts: MediaManagerOptions);
    /** Return the currently active local stream, if any. */
    getLocalStream(): MediaStream | null;
    /** (Re)initialize local stream using current constraints and emit `devices_updated`. */
    initLocalStream(): Promise<void>;
    refreshDevices(): Promise<GroupedDevices>;
    /**
     * Re-acquire default input devices when `devicechange` fires and replace local tracks in-place.
     * Emits `device_hotswapped` with the swapped kind. Does nothing if user explicitly selected devices.
     */
    private handleDeviceHotSwap;
    /** Enumerate and group available input/output devices. */
    listDevices(): Promise<GroupedDevices>;
    /** Pause local track of given kind (audio/video) without renegotiation. */
    pauseLocalTrack(kind: "audio" | "video"): void;
    /** Resume local track of given kind (audio/video). */
    resumeLocalTrack(kind: "audio" | "video"): void;
    /** Update video constraints to use a specific deviceId or facingMode and refresh stream. */
    selectVideoInput(source: string | {
        facingMode: "user" | "environment";
    }): Promise<void>;
    /** Set audio output device (sinkId) for a given media element; stores selection for future emits. */
    setAudioOutput(deviceId: string, element?: HTMLMediaElement | null): Promise<void>;
    /** Update audio constraints to use a specific deviceId and refresh stream. */
    selectAudioInput(deviceId: string): Promise<void>;
    /**
     * Turn off the camera device: stop and remove local video track(s).
     * This turns off the camera light without renegotiation. Remote side will see video muted.
     */
    turnOffLocalCamera(): void;
    /**
     * Re-enable camera: if no local video track exists, reacquire one with current constraints and add it.
     * Does not renegotiate; callers should use replaceTrack on senders (handled by adaptor.applyLocalTracks).
     */
    turnOnLocalCamera(): Promise<void>;
    private getBlackVideoTrack;
    private clearBlackVideoTrackTimer;
    private stopBlackVideoTrack;
    /** Disable sending from the current local audio track(s). */
    muteLocalMic(): void;
    /** Enable sending from the current local audio track(s). */
    unmuteLocalMic(): void;
    /** Replace local video track with a screen capture track. If system audio is available, mix with mic. */
    startScreenShare(): Promise<void>;
    /** Restore camera video track by reinitializing getUserMedia with current constraints. */
    stopScreenShare(): Promise<void>;
    /** Start screen+camera overlay mode using canvas composition (v1 parity). */
    startScreenWithCameraOverlay(): Promise<void>;
    /** Stop screen+camera overlay and restore camera. */
    stopScreenWithCameraOverlay(): Promise<void>;
    private audioContext;
    private primaryGainNode;
    private secondaryGainNode;
    private localMeterProc?;
    private localMeterTimer;
    private mutedProbeStream;
    private lastVolume;
    private gainInputStream;
    /** Set output volume (0..1) for local publishing stream. */
    setVolumeLevel(level: number): void;
    /** Ensure local audio runs through a GainNode for volume control and replace the track.
     *  Important: Use a dedicated mic capture stream as source to avoid feedback loops with localStream.
     */
    private installGainNodeForLocalAudio;
    /** Mix system audio (screen) and mic into a single audio track. */
    private mixAudioStreams;
    /** Enable/disable secondary (mic) audio in mixed audio mode. */
    enableSecondStreamInMixedAudio(enable: boolean): void;
    /** Enable simple audio level metering for the local stream. */
    enableAudioLevelForLocalStream(callback: (level: number) => void, periodMs?: number): Promise<void>;
    disableAudioLevelForLocalStream(): void;
    /** Probe mic while muted to notify if speaking. */
    enableAudioLevelWhenMuted(callback: (speaking: boolean) => void, threshold?: number): Promise<void>;
    disableAudioLevelWhenMuted(): void;
    private replaceLocalVideoTrack;
    private replaceLocalAudioTrack;
}
//# sourceMappingURL=media-manager.d.ts.map