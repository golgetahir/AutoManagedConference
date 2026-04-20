export declare class Emitter<EventMap extends Record<string, unknown>> {
    private handlers;
    on<K extends keyof EventMap>(event: K, handler: (payload: EventMap[K]) => void): void;
    off<K extends keyof EventMap>(event: K, handler: (payload: EventMap[K]) => void): void;
    once<K extends keyof EventMap>(event: K, handler: (payload: EventMap[K]) => void): void;
    emit<K extends keyof EventMap>(event: K, payload: EventMap[K]): void;
}
//# sourceMappingURL=emitter.d.ts.map