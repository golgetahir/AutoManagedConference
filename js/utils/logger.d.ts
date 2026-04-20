export type LogLevel = "debug" | "info" | "warn" | "error" | "none";
export interface ILogger {
    level: LogLevel;
    debug(message: string, ...args: unknown[]): void;
    info(message: string, ...args: unknown[]): void;
    warn(message: string, ...args: unknown[]): void;
    error(message: string, ...args: unknown[]): void;
}
export declare class Logger implements ILogger {
    level: LogLevel;
    constructor(level?: LogLevel);
    private enabled;
    debug(message: string, ...args: unknown[]): void;
    info(message: string, ...args: unknown[]): void;
    warn(message: string, ...args: unknown[]): void;
    error(message: string, ...args: unknown[]): void;
}
//# sourceMappingURL=logger.d.ts.map