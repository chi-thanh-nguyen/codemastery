import { Typography } from '@mui/material';
import { GuidanceEntry } from '../../../shared/components/GuidanceStack';
import type { GuidanceEntryData } from '../../../shared/components/GuidanceStack';
import { recommendationMeta } from '../../../shared/components/StatusPill';
import type { RecommendationView } from '../types/masteryTypes';

/** Guidance entry for one recommendation: type, target lesson and the backend's reason, verbatim. */
export function recommendationEntry(recommendation: RecommendationView, onOpen?: (lessonId: string) => void, lessonHref?: (lessonId: string) => string): GuidanceEntryData {
    const meta = recommendationMeta[recommendation.type];
    return {
        id: recommendation.id, group: 'Recommendations', tone: 'lilac', icon: meta.icon, type: `Recommended · ${meta.label}`, meta: recommendation.createdAtLabel,
        body: <>
            <Typography sx={{ fontWeight: 600 }}>{recommendation.targetLessonTitle}</Typography>
            <Typography variant="body2" sx={{ mt: .5, color: 'text.secondary', whiteSpace: 'pre-wrap' }}>{recommendation.reason}</Typography>
            {recommendation.targetCompleted && <Typography variant="body2" sx={{ mt: .5 }}>You've completed this lesson. Reviewing it again is still recommended.</Typography>}
        </>,
        action: lessonHref ? { label: 'Open lesson', href: lessonHref(recommendation.targetLessonId), onClick: onOpen && (() => onOpen(recommendation.targetLessonId)) } : onOpen ? { label: 'Open lesson', onClick: () => onOpen(recommendation.targetLessonId) } : undefined,
    };
}

export function NextRecommendedCard({ recommendation, onOpen }: { recommendation: RecommendationView; onOpen?: (lessonId: string) => void }) {
    return <GuidanceEntry component="div" entry={recommendationEntry(recommendation, onOpen)} />;
}
