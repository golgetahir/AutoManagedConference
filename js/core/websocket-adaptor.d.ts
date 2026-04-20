import { type LogLevel } from "../utils/logger.js";
import { Emitter } from "./emitter.js";
import type { EventMap } from "./events.js";
/**
 * Minimal interface implemented by the signaling transport.
 */
export interface IWebSocketAdaptor {
    isConnected(): boolean;
    isConnecting(): boolean;
    send(text: string): void;
    close(): void;
}
/**
 * Configuration options for {@link WebSocketAdaptor}.
 */
export interface WebSocketAdaptorOptions {
    websocketURL?: string;
    /** HTTP endpoint URL (e.g. Lambda URL) that returns the websocket URL for auto-managed instances */
    httpEndpointUrl?: string;
    /** Access token sent as a query parameter when resolving the HTTP endpoint */
    httpEndpointAccessToken?: string;
    /** Maximum time (ms) to wait for endpoint resolution + instance readiness (default: 120000) */
    endpointTimeoutMs?: number;
    /** Interval (ms) between retry attempts when polling the endpoint or instance (default: 3000) */
    endpointRetryMs?: number;
    webrtcadaptor: {
        notifyEventListeners: (info: string, obj?: unknown) => void;
    };
    debug?: boolean | LogLevel;
}
/**
 * Thin wrapper around WebSocket that adapts Ant Media's signaling protocol
 * and emits typed events to the adaptor.
 *
 * Supports two connection modes:
 * 1. **Direct WebSocket** — when `websocketURL` is provided, connects immediately.
 * 2. **Auto-managed endpoint** — when `httpEndpointUrl` is provided, resolves the
 *    actual WebSocket URL via the HTTP endpoint (e.g. AWS Lambda), polls until the
 *    instance is ready, then connects.
 */
export declare class WebSocketAdaptor extends Emitter<EventMap> implements IWebSocketAdaptor {
    private ws?;
    private connecting;
    private connected;
    private opts;
    private log;
    private pingTimer;
    private endpointAborted;
    /**
     * Create a new WebSocket adaptor.
     */
    constructor(opts: WebSocketAdaptorOptions);
    /**
     * Resolves the actual WebSocket URL from the HTTP endpoint (Lambda) and waits
     * for the backend instance to become ready before opening the WebSocket.
     */
    private resolveEndpointAndConnect;
    /**
     * Builds the endpoint URL with query parameters (source=sdk, optional accessToken).
     */
    private buildEndpointUrl;
    private delay;
    private startPing;
    private clearPing;
    /**
     * Opens a WebSocket connection to the given URL and wires up event handlers.
     */
    private initWebSocket;
    isConnected(): boolean;
    isConnecting(): boolean;
    send(text: string): void;
    close(): void;
}
//# sourceMappingURL=websocket-adaptor.d.ts.map