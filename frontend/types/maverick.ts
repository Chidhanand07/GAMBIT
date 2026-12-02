// POST /api/maverick-move error bodies (ADR 0009): a stable `code` the offline page turns into a
// message; `error` and `detail` stay for logs and older clients.

export type EngineErrorCode =
    /** The engine key is not configured on the web server. */
    | 'engine_unconfigured'
    /** Nothing answers /computer-move at GAMBIT_ENGINE_URL (wrong URL, or the service is gone). */
    | 'engine_not_found'
    /** The engine refused X-Engine-Key: the shared secret differs between the web app and the engine. */
    | 'engine_rejected'
    /** No answer after a wake-up retry: a cold start that is still running. */
    | 'engine_waking'
    /** The engine could not be reached at all. */
    | 'engine_unreachable'
    /** The engine's Stockfish pool is saturated (503 + Retry-After). */
    | 'engine_busy'
    /** Any other engine error (400 bad position, 5xx). */
    | 'engine_error';

export interface EngineErrorBody {
    error: string;
    code: EngineErrorCode;
    detail?: string;
}
