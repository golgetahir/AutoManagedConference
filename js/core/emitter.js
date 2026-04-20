export class Emitter {
    constructor() {
        this.handlers = new Map();
    }
    on(event, handler) {
        if (!this.handlers.has(event))
            this.handlers.set(event, new Set());
        // TypeScript cannot narrow Set element type per key; wrap to preserve type safety
        const wrapped = ((p) => handler(p));
        wrapped.original = handler;
        this.handlers.get(event).add(wrapped);
    }
    off(event, handler) {
        const set = this.handlers.get(event);
        if (!set)
            return;
        for (const fn of Array.from(set)) {
            if (fn.original === handler) {
                set.delete(fn);
            }
        }
    }
    once(event, handler) {
        const wrap = (payload) => {
            this.off(event, wrap);
            handler(payload);
        };
        this.on(event, wrap);
    }
    emit(event, payload) {
        const set = this.handlers.get(event);
        if (!set)
            return;
        for (const fn of Array.from(set)) {
            try {
                fn(payload);
            }
            catch (e) {
                console.warn(e);
            }
        }
    }
}
