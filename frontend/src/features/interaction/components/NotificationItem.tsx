import { Box, Button, Typography } from '@mui/material';
import { generatePath, Link } from 'react-router';
import { ROUTE_PATHS, isDestinationLive } from '../../../routes/routePaths';
import type { UserRole } from '../../auth/types/authTypes';
import type { NotificationDestination } from '../api/notificationApi';
import { PresentationIcon } from '../../../shared/components/PresentationIcon';
import { interactionTransition, radius, roles } from '../../../app/theme/theme';
import type { NotificationItemModel } from '../api/notificationApi';

export interface NotificationRow extends Pick<NotificationItemModel, 'id' | 'message' | 'read' | 'destination'> {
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

/** S15 plain-text content, with a native link only for authoritative destination metadata. */
export function NotificationItem({ notification, onMarkRead, pending = false, href }: {
    href?: string; notification: NotificationRow; onMarkRead?: (id: string) => void; pending?: boolean;
}) {
    const content = <>
        <Box aria-hidden sx={{ width: 40, height: 40, borderRadius: '50%', bgcolor: roles.bg.fill, color: roles.text.secondary,
            display: 'grid', placeItems: 'center', '& svg': { fontSize: 20 } }}><PresentationIcon name="bell" /></Box>
        <Box sx={{ minWidth: 0 }}>
            <Typography component="span" variant={notification.read ? 'body1' : 'subtitle1'} sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{notification.message}</Typography>
            <Typography component="time" dateTime={notification.createdAt} variant="caption" sx={{ display: 'block', mt: .5, color: roles.text.secondary }}>{notification.createdAtLabel}</Typography>
        </Box>
        {href && <PresentationIcon name="arrow-right" sx={{ fontSize: 20, color: roles.accent.link, mt: .25 }} />}
    </>;
    const primarySx = { display: 'grid', gridTemplateColumns: href ? '40px minmax(0, 1fr) 20px' : '40px minmax(0, 1fr)',
        alignItems: 'start', columnGap: 2, minWidth: 0, minHeight: 44, p: 1.5, boxSizing: 'border-box', borderRadius: `${radius.sm}px`,
        color: roles.text.primary, textDecoration: 'none', transition: interactionTransition };
    return <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr) 10px', sm: 'minmax(0, 1fr) auto 10px' },
        alignItems: 'start', columnGap: .5, rowGap: .5, px: { xs: .5, sm: 1.5 }, py: .5 }}>
        {href ? <Box component={Link} to={href} data-notification-link aria-label={notification.message} sx={{ ...primarySx,
            '@media (hover: hover) and (pointer: fine)': { '&:hover': { bgcolor: roles.bg.rowHover } },
            '&:focus-visible': { outline: `2px solid ${roles.focus.ring}`, outlineOffset: -2, bgcolor: roles.bg.rowHover } }}>
            {content}
        </Box> : <Box sx={primarySx}>{content}</Box>}
        {!notification.read && <>
            {onMarkRead && <Button variant="text" size="small" disabled={pending} aria-busy={pending || undefined}
                sx={{ minHeight: 44, mt: { xs: 0, sm: 1.5 }, ml: { xs: 8.5, sm: 0 }, gridColumn: { xs: 1, sm: 2 }, gridRow: { xs: 2, sm: 1 }, justifySelf: 'start' }} onClick={() => onMarkRead(notification.id)}>Mark as read</Button>}
            <Box sx={{ gridColumn: { xs: 2, sm: 3 }, gridRow: 1, pt: 2.5 }}>
                <Box aria-hidden sx={{ width: 10, height: 10, borderRadius: '50%', bgcolor: roles.accent.link }} />
                <span className="cm-visually-hidden">Unread</span>
            </Box>
        </>}
    </Box>;
}
