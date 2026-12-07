import { useCallback } from 'react';
import { Button, Typography } from '@mui/material';
import { Link, useLocation, useNavigate } from 'react-router';
import { useAuth } from '../../auth/hooks/useAuth';
import type { GuidanceEntryData } from '../../../shared/components/GuidanceStack';
import { PagedGuidanceGroup } from '../../../shared/components/PagedGuidanceGroup';
import { ROUTE_PATHS } from '../../../routes/routePaths';
import { readNotificationActivity, type NotificationItemModel } from '../api/notificationApi';
import { notificationHref, notificationPresentation } from './NotificationItem';

const presentation = {
    CONTENT: { tone: 'sky', icon: 'info', type: 'New content', label: 'Open content' },
    DEADLINE: { tone: 'butter', icon: 'clock', type: 'Deadline reminder', label: 'Open assignment' },
    RESULT: { tone: 'mint', icon: 'check-circle', type: 'Result available', label: 'View result' },
    REPLY: { tone: 'sky', icon: 'message', type: 'New reply', label: 'Open discussion' },
    GRADING: { tone: 'butter', icon: 'assignment', type: 'Submission received', label: 'Open grading' },
} as const;

/** A typed row with a live destination for this role; legacy or unreachable rows are omitted. */
export function activityEntry(row: NotificationItemModel, role: Parameters<typeof notificationHref>[1], navigate: (href: string) => void): GuidanceEntryData | null {
    if (!row.type || row.type === 'RECOMMENDATION') return null;
    const href = notificationHref(row.destination, role);
    if (!href) return null;
    const { label, ...view } = presentation[row.type];
    const semantic = notificationPresentation(row.type);
    return { id: row.id, group: view.type, ...view, tone: semantic.tone, icon: semantic.icon, body: <><Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{row.message}</Typography>
        <Typography component="time" variant="caption" dateTime={row.createdAt} sx={{ display: 'block', mt: 1, color: 'text.secondary' }}>
            {new Date(row.createdAt).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' })}</Typography></>,
        action: { href, label, onClick: () => navigate(href) } };
}

/** Route-composed Interaction surface (CT11). Reading or opening never acknowledges a notification. */
export function NotificationActivity({ title = 'Recent activity' }: { title?: string }) {
    const { generation, isCurrent: isSession, user } = useAuth(), location = useLocation(), navigate = useNavigate();
    const isCurrent = useCallback(() => isSession(generation), [isSession, generation]);
    const entry = useCallback((row: NotificationItemModel) => activityEntry(row, user?.role, href => { void navigate(href); }), [user?.role, navigate]);
    return <PagedGuidanceGroup identity={`${generation}|${location.key}`} title={title} read={readNotificationActivity} entry={entry}
        isCurrent={isCurrent} emptyText="No unread activity to show.">
        <Button component={Link} to={ROUTE_PATHS.NOTIFICATIONS} sx={{ mt: 1, maxWidth: '100%', whiteSpace: 'normal' }}>View notifications</Button>
    </PagedGuidanceGroup>;
}
