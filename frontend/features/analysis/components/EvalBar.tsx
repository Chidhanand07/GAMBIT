import { cn } from '@/lib/design/cn';
import { EVAL_BAR_DISABLED_HINT, evalBarModel } from '../evalBar';
import type { EngineAnalysis } from '../types';

interface EvalBarProps {
    data: EngineAnalysis | null;
    /** The engine switch: off, the bar is neutral and visibly disabled. */
    enabled: boolean;
    /** The board shows Black at the bottom: White's share moves to the top with it. */
    flipped: boolean;
}

/**
 * The 14px vertical evaluation bar beside the board (Analysis.dc.html): White's share from the
 * engine's evaluation (±10 pawns fill it, a forced mate fills it and reads M#), animated, and
 * flipped with the board. Off: neutral, dimmed, with a hint to turn the engine on (ADR 0025).
 */
export function EvalBar({ data, enabled, flipped }: EvalBarProps) {
    const m = evalBarModel({ data, enabled, flipped });
    return (
        <div
            className="flex shrink-0 flex-col items-center gap-1"
            title={m.disabled ? EVAL_BAR_DISABLED_HINT : undefined}
        >
            <div
                role="img"
                aria-label={m.label}
                aria-disabled={m.disabled || undefined}
                data-testid="eval-bar"
                className={cn(
                    'box-content flex w-[14px] flex-1 overflow-hidden rounded-pill border-1 border-line',
                    m.whiteOnTop ? 'flex-col-reverse' : 'flex-col',
                    m.disabled && 'opacity-40',
                )}
            >
                <span
                    data-testid="eval-bar-black"
                    className="basis-0 bg-piece-glyph-black motion-safe:transition-[flex-grow] motion-safe:duration-500 motion-safe:ease-out"
                    style={{ flexGrow: 100 - m.whitePercent }}
                />
                <span
                    data-testid="eval-bar-white"
                    className="basis-0 bg-ink motion-safe:transition-[flex-grow] motion-safe:duration-500 motion-safe:ease-out"
                    style={{ flexGrow: m.whitePercent }}
                />
            </div>
            <span aria-hidden="true" className="min-h-[14px] font-mono text-[10px] leading-none text-ink-muted">
                {m.text}
            </span>
        </div>
    );
}
