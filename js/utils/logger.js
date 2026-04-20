const order = {
    debug: 10,
    info: 20,
    warn: 30,
    error: 40,
};
export class Logger {
    constructor(level = "info") {
        this.level = level;
    }
    enabled(target) {
        if (this.level === "none")
            return false;
        if (this.level === target)
            return true;
        // allow higher-severity logs when level is lower number (debug < info < warn < error)
        const min = order[this.level];
        const cur = order[target];
        return cur >= min;
    }
    debug(message, ...args) {
        if (this.enabled("debug"))
            console.debug(`[AMS][DEBUG] ${message}`, ...args);
    }
    info(message, ...args) {
        if (this.enabled("info"))
            console.info(`[AMS][INFO] ${message}`, ...args);
    }
    warn(message, ...args) {
        if (this.enabled("warn"))
            console.warn(`[AMS][WARN] ${message}`, ...args);
    }
    error(message, ...args) {
        if (this.enabled("error"))
            console.error(`[AMS][ERROR] ${message}`, ...args);
    }
}
