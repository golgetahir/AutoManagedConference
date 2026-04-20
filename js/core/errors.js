/**
 * Standardized error type produced by the SDK. Use {@link code} for programmatic handling.
 */
export class SDKError extends Error {
    constructor(code, message, info) {
        super(message ?? code);
        this.name = "SDKError";
        this.code = code;
        this.info = info;
    }
}
