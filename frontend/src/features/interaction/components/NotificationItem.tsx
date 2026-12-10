import { Box, Button, Typography } from '@mui/material';
import { generatePath, Link } from 'react-router';
import { ROUTE_PATHS, isDestinationLive } from '../../../routes/routePaths';
import type { UserRole } from '../../auth/types/authTypes';
import type { NotificationDestination } from '../api/notificationApi';
import { PresentationIcon } from '../../../shared/components/PresentationIcon';
import type { Tone } from '../../../app/theme/theme';
import type { PresentationIconName } from '../../../shared/components/PresentationIcon';
import { interactionTransition, radius, roles, tones } from '../../../app/theme/theme';
import type { NotificationItemModel } from '../api/notificationApi';

export interface NotificationRow extends Pick<NotificationItemModel, 'id' | 'message' | 'read' | 'destination' | 'type'> {
    createdAtLabel: string;
    createdAt?: string;
    dayGroup: string;
}

/** Resolve only decoded, allowlisted identities through the canonical CT16 registry. */
export function notificationHref(destination: NotificationDestination | undefined, role?: UserRole): string | undefined {
    if (!destination) return undefined;
    const { courseId, resourceId } = destination;
    let href: string;
    if (destination.kind === 'GRADING') {
        if (role !== 'Instructor') return undefined;
        href = ROUTE_PATHS.TEACH_GRADING + '?' + new URLSearchParams({ courseId, assignmentId: resourceId! });
    } else if (destination.kind === 'DISCUSSION') {
        if (role === 'Instructor') href = generatePath(ROUTE_PATHS.TEACH_QA, { courseId }) + '?' + new URLSearchParams({ lessonId: resourceId! });
        else if (role === 'Learner') href = generatePath(ROUTE_PATHS.COURSE_LESSON, { courseId, lessonId: resourceId! }) + '#discussion';
        else return undefined;
    } else {
        if (role !== 'Learner') return undefined;
        switch (destination.kind) {
            case 'COURSE': href = generatePath(ROUTE_PATHS.COURSE_LEARN, { courseId }); break;
            case 'LESSON': href = generatePath(ROUTE_PATHS.COURSE_LESSON, { courseId, lessonId: destination.resourceId }); break;
            case 'ASSIGNMENT': href = generatePath(ROUTE_PATHS.COURSE_ASSIGNMENT, { courseId, assignmentId: destination.resourceId }); break;
            case 'QUIZ': href = generatePath(ROUTE_PATHS.COURSE_QUIZ, { courseId, quizId: destination.resourceId }); break;
            case 'QUIZ_RESULT': href = generatePath(ROUTE_PATHS.COURSE_ATTEMPT, { courseId, attemptId: destination.resourceId }) + '?' + new URLSearchParams({ quizId: destination.quizId }); break;
        }
    }
    return isDestinationLive(href.split(/[?#]/)[0], role) ? href : undefined;
}

const notificationKinds: Record<NonNullable<NotificationItemModel['type']>, { tone: Tone; icon: PresentationIconName; label: string }> = {
    CONTENT: { tone:'sky', icon:'book', label:'New content' },
    DEADLINE: { tone:'butter', icon:'clock', label:'Deadline reminder' },
    RESULT: { tone:'mint', icon:'check-circle', label:'Assessment result' },
    REPLY: { tone:'sky', icon:'reply', label:'Discussion reply' },
    RECOMMENDATION: { tone:'lilac', icon:'route', label:'Learning recommendation' },
    GRADING: { tone:'butter', icon:'assignment', label:'Submission received' },
};
const legacyKind = { tone:'neutral' as const, icon:'bell' as const, label:'Notification' };
/** Only authoritative typed metadata determines the category; never inspect message text. */
export const notificationPresentation = (type: NotificationItemModel['type']) => type ? notificationKinds[type] ?? legacyKind : legacyKind;
const destinationLabels: Record<NotificationDestination['kind'], string> = {
    COURSE:'Open course', LESSON:'Open lesson', ASSIGNMENT:'Open assignment', QUIZ:'Open quiz',
    QUIZ_RESULT:'View result', GRADING:'Open grading', DISCUSSION:'Open discussion',
};

/** S15 typed inbox row. Destination navigation and read acknowledgement are separate explicit actions. */
export function NotificationItem({ notification, onMarkRead, pending = false, href }: {
    href?: string; notification: NotificationRow; onMarkRead?: (id: string) => void; pending?: boolean;
}) {
    const category = notificationPresentation(notification.type), tone = tones[category.tone];
    const label = notification.destination ? destinationLabels[notification.destination.kind] : 'Open notification';
    return <Box data-notification-type={notification.type ?? 'legacy'} data-notification-read={String(notification.read)} sx={{ display:'grid', gridTemplateColumns:'40px minmax(0, 1fr)',
        alignItems:'start', gap:2, px:{xs:2,sm:3}, py:2.5,
        bgcolor: notification.read ? roles.bg.surface : roles.bg.fill }}>
        <Box aria-hidden data-notification-icon sx={{ width:40, height:40, borderRadius:'50%', bgcolor:tone.tint, color:tone.strong,
            display:'grid', placeItems:'center' }}><PresentationIcon name={category.icon} sx={{fontSize:20}} /></Box>
        <Box sx={{ minWidth:0 }}>
            <Box sx={{ display:'flex', flexWrap:'wrap', alignItems:'center', gap:1, mb:.75 }}>
                <Typography component="h3" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1, minWidth: 0, fontSize:'.9375rem', fontWeight:notification.read ? 500 : 600, color:notification.read ? roles.text.strongSecondary : roles.text.primary }}>
                    <span>{category.label}</span>
                    {!notification.read && <Box component="span" aria-hidden data-notification-unread sx={{ width: 8, height: 8, flexShrink: 0, borderRadius: '50%', bgcolor: roles.accent.linkOnTint,
                        '@media (forced-colors: active)': { bgcolor: 'CanvasText', border: '1px solid CanvasText', forcedColorAdjust: 'none' } }} />}
                    <span className="cm-visually-hidden">{notification.read ? ', Read' : ', Unread'}</span>
                </Typography>
            </Box>
            <Typography component="p" data-notification-message sx={{ m:0, fontWeight:400, whiteSpace:'pre-wrap', overflowWrap:'anywhere' }}>{notification.message}</Typography>
            <Box sx={{ display:'flex', flexWrap:'wrap', alignItems:'center', columnGap:1, mt:1, color:roles.text.secondary }}>
                <Typography component="time" dateTime={notification.createdAt} variant="caption">{notification.createdAtLabel}</Typography>
            </Box>
            {(href || !notification.read && onMarkRead) && <Box sx={{ display:'flex', flexWrap:'wrap', columnGap:2, mt:.5, alignItems:'center' }}>
                {href && <Box component={Link} to={href} data-notification-link aria-label={`${label}: ${notification.message}`} sx={{ display:'inline-flex', alignItems:'center', minHeight:44,
                    color:notification.read ? roles.accent.link : roles.accent.linkOnTint, fontSize:'.9375rem', fontWeight:500, textDecoration:'none', borderRadius:`${radius.xs}px`, transition:interactionTransition,
                    '&:hover':{textDecoration:'underline',textUnderlineOffset:'3px'}, '&:focus-visible':{outline:`2px solid ${roles.focus.ring}`,outlineOffset:2} }}>{label}</Box>}
                {!notification.read && onMarkRead && <Button variant="text" size="small" disabled={pending} aria-busy={pending || undefined}
                    sx={{ minHeight:44, px:1, color:roles.text.secondary }} onClick={() => onMarkRead(notification.id)}>Mark as read</Button>}
            </Box>}
        </Box>
    </Box>;
}
