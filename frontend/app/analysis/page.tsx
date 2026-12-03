import { AnalysisRoute } from '@/features/analysis/components/AnalysisRoute';

/** /analysis, or /analysis?game=<id> to open a finished game with its review (F-134). Static (ADR 0026). */
export default function AnalysisPage() {
    return <AnalysisRoute />;
}
