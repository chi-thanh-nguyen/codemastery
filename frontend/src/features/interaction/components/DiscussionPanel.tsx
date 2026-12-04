import { useEffect, useId, useRef, useState } from 'react';
import { Alert, Snackbar, Box, Button, IconButton, Menu, MenuItem, TextField, Typography } from '@mui/material';
import { PresentationIcon } from '../../../shared/components/PresentationIcon';
import { StatusPill } from '../../../shared/components/StatusPill';
import { Monogram } from '../../../shared/components/AppHeader';
import { ErrorView, LoadingView } from '../../../shared/components/StatusViews';
import type { DiscussionPostView, DiscussionReplyView } from '../types/interactionTypes';
import { radius, roles } from '../../../app/theme/theme';
import { useAuth } from '../../auth/hooks/useAuth';
import { useDiscussion } from '../hooks/useDiscussion';
import { ApiError } from '../../../shared/types/apiTypes';
import { ReportContentDialog } from './ReportContentDialog';
import type { DiscussionThread } from '../types/interactionTypes';
import { isDiscussionText } from '../api/discussionApi';

interface ReplyDraft { open: boolean; text: string; error: string | null }
const emptyReply: ReplyDraft = { open: false, text: '', error: null };

export interface DiscussionPanelProps {
    lessonTitle: string;
    posts: DiscussionPostView[];
    onAsk?: (text: string) => void | Promise<unknown>;
    onReply?: (postId: string, text: string) => void | Promise<unknown>;
    onReport?: (postId: string, trigger?: HTMLElement) => void;
    /** Both learners with lesson access and the owning instructor can reply (CT30). */
    canReply: boolean;
    title?: string;
    posting?: boolean;
    loading?: boolean;
    error?: string | null;
    onRetry?: () => void;
    hasMore?: boolean;
    loadingMore?: boolean;
    onLoadMore?: () => void;
    emptyMessage?: string;
}

/** Lesson Q&A: questions newest first, one level of replies oldest first (CT30 / DESIGN.md › S8a). */
export function DiscussionPanel({
    lessonTitle,
    posts,
    onAsk,
    onReply,
    onReport,
    canReply,
    title = 'Questions',
    posting = false,
    loading = false,
    error = null,
    onRetry,
    hasMore = false,
    loadingMore = false,
    onLoadMore,
    emptyMessage = 'Ask the first question about this lesson.',
}: DiscussionPanelProps) {
    const titleId = useId();
    const sending = useRef(false), mounted = useRef(false);
    useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
    const [draft, setDraft] = useState('');
    const [formError, setFormError] = useState<string | null>(null);
    // The list may unmount during an authoritative read. Drafts belong to the keyed
    // discussion scope, not to a transient row. A missing/hidden target gets no control.
    const [replyDrafts, setReplyDrafts] = useState<Record<string, ReplyDraft>>({});
    const editReply = (id: string, patch: Partial<ReplyDraft>) => {
        if (mounted.current) setReplyDrafts(previous => ({ ...previous, [id]: { ...(previous[id] ?? emptyReply), ...patch } }));
    };
    const sendReply = async (id: string, text: string) => {
        editReply(id, { error: null });
        try {
            await onReply!(id, text);
            // A decoded current 201 confirms the write even if its follow-up GET fails
            // or temporarily removes the originating row. Never retain it as a retry draft.
            editReply(id, emptyReply);
        } catch (failure) {
            if (!(failure instanceof ApiError && failure.kind === 'cancelled')) {
                editReply(id, { error: failure instanceof ApiError ? failure.message : "Couldn't post reply. Try again." });
            }
            throw failure;
        }
    };

    const visiblePosts = posts.filter((post) => !post.hidden);

    return (
        <Box component="section" aria-labelledby={titleId}>
            <Typography id={titleId} component="h2" variant="h2" sx={{ mb: 0.5 }}>
                {title}
            </Typography>
            <Typography variant="body2" sx={{ color: roles.text.secondary, mb: 3 }}>
                Questions about “{lessonTitle}”.
            </Typography>

            {onRetry && <Button variant="text" onClick={onRetry} disabled={loading || posting} sx={{ mb: 2 }}>Refresh questions</Button>}

            {onAsk && (
                <Box
                    component="form"
                    onSubmit={async (event) => {
                        event.preventDefault();
                        if (sending.current || posting) return;
                        if (!isDiscussionText(draft)) {
                            setFormError('Write your question first.');
                            return;
                        }
                        sending.current = true;
                        setFormError(null);
                        try {
                            await onAsk(draft);
                            if (mounted.current) setDraft('');
                        } catch (err: unknown) {
                            if (mounted.current && !(err instanceof ApiError && err.kind === 'cancelled')) setFormError(err instanceof ApiError ? err.message : "Couldn't post your question. Try again.");
                        } finally {
                            sending.current = false;
                        }
                    }}
                    sx={{ bgcolor: roles.bg.surface, borderRadius: `${radius.lg}px`, p: 2.5, mb: 3 }}
                >
                    <TextField
                        label="Ask a question"
                        name="question"
                        multiline
                        minRows={3}
                        fullWidth
                        disabled={posting || loading || !!error}
                        value={draft}
                        onChange={(event) => setDraft(event.target.value)}
                        error={!!formError}
                        helperText={
                            formError ?? 'Be specific: include the line of code or the step that confused you.'
                        }
                    />
                    <Box sx={{ display: 'flex', justifyContent: 'flex-end', mt: 1.5 }}>
                        <Button
                            type="submit"
                            variant="contained"
                            disabled={posting || loading || !!error}
                            startIcon={<PresentationIcon name="send" />}
                        >
                            {posting ? 'Posting…' : 'Post question'}
                        </Button>
                    </Box>
                </Box>
            )}

            {loading ? (
                <LoadingView message="Loading questions…" />
            ) : error ? (
                <ErrorView title="Couldn't load questions" message={error} onRetry={onRetry} />
            ) : visiblePosts.length === 0 ? (
                <Box
                    sx={{
                        border: `1.5px dashed ${roles.line.strong}`,
                        borderRadius: `${radius.lg}px`,
                        p: 3,
                        textAlign: 'center',
                    }}
                >
                    <Typography sx={{ fontWeight: 600 }}>No questions yet</Typography>
                    <Typography variant="body2" sx={{ color: roles.text.secondary, mt: 0.5 }}>
                        {emptyMessage}
                    </Typography>
                </Box>
            ) : (
                <Box sx={{ display: 'grid', gap: 2 }}>
                    <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0, display: 'grid', gap: 2 }}>
                        {visiblePosts.map((post) => {
                            const visibleReplies = post.replies.filter((r) => !r.hidden);
                            return (
                                <Box
                                    component="li"
                                    key={post.id}
                                    sx={{ bgcolor: roles.bg.surface, borderRadius: `${radius.lg}px`, p: { xs: 2, sm: 2.5 } }}
                                >
                                    <Post item={post} onReport={onReport} />
                                    {visibleReplies.length > 0 && (
                                        <Box
                                            component="ul"
                                            aria-label="Replies"
                                            sx={{
                                                listStyle: 'none',
                                                m: 0,
                                                mt: 2,
                                                p: 0,
                                                pl: { xs: 2, sm: 6 },
                                                display: 'grid',
                                                gap: 2,
                                                borderLeft: { xs: `2px solid ${roles.line.hairline}`, sm: 0 },
                                            }}
                                        >
                                            {visibleReplies.map((reply) => (
                                                <Box component="li" key={reply.id}>
                                                    <Post item={reply} onReport={onReport} />
                                                </Box>
                                            ))}
                                        </Box>
                                    )}
                                    {canReply && onReply && (
                                        <ReplyComposer disabled={posting || loading || !!error} draft={replyDrafts[post.id] ?? emptyReply}
                                            onChange={patch => editReply(post.id, patch)} onSend={text => sendReply(post.id, text)} />
                                    )}
                                </Box>
                            );
                        })}
                    </Box>

                    {hasMore && onLoadMore && (
                        <Box sx={{ display: 'flex', justifyContent: 'center', mt: 1 }}>
                            <Button variant="outlined" onClick={onLoadMore} disabled={loadingMore}>
                                {loadingMore ? 'Loading more…' : 'Show more questions'}
                            </Button>
                        </Box>
                    )}
                </Box>
            )}
        </Box>
    );
}

function Post({ item, onReport }: { item: DiscussionReplyView; onReport?: (id: string, trigger?: HTMLElement) => void }) {
    const trigger = useRef<HTMLButtonElement>(null);
    const [menu, setMenu] = useState<HTMLElement | null>(null);
    const authorName = item.author?.trim() ? item.author : 'Unknown user';

    return (
        <Box sx={{ display: 'flex', gap: 1.5, alignItems: 'flex-start' }}>
            <Monogram name={item.author} userId={item.authorId} size={36} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                    <Typography sx={{ fontWeight: 600, overflowWrap: 'anywhere' }}>{authorName}</Typography>
                    {item.role === 'Instructor' && (
                        <StatusPill size="tag" tone="sky" icon="user">
                            Instructor
                        </StatusPill>
                    )}
                    {item.mine && (
                        <StatusPill size="tag" tone="neutral">
                            You
                        </StatusPill>
                    )}
                    <Typography variant="caption" sx={{ color: roles.text.secondary }}>
                        {item.createdAtLabel}
                    </Typography>
                </Box>
                <Typography sx={{ mt: 0.5, overflowWrap: 'anywhere', whiteSpace: 'pre-wrap' }}>
                    {item.body}
                </Typography>
            </Box>
            {onReport && (
                <>
                    <IconButton
                        ref={trigger}
                        aria-label={`More actions for ${authorName}'s post`}
                        aria-haspopup="menu"
                        aria-expanded={!!menu || undefined}
                        onClick={(event) => setMenu(event.currentTarget)}
                        sx={{ width: 44, height: 44 }}
                    >
                        <PresentationIcon name="more" sx={{ fontSize: 20 }} />
                    </IconButton>
                    <Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(null)}>
                        <MenuItem
                            onClick={() => {
                                setMenu(null);
                                onReport(item.id, trigger.current ?? undefined);
                            }}
                        >
                            <PresentationIcon name="flag" sx={{ fontSize: 18, mr: 1 }} />
                            Report post
                        </MenuItem>
                    </Menu>
                </>
            )}
        </Box>
    );
}

function ReplyComposer({
    onSend,
    disabled = false,
    draft, onChange,
}: {
    draft: ReplyDraft;
    onChange: (patch: Partial<ReplyDraft>) => void;
    onSend: (text: string) => void | Promise<unknown>;
    disabled?: boolean;
}) {
    const sending = useRef(false);
    const { open, text, error: replyError } = draft;

    if (!open) {
        return (
            <Button
                variant="text"
                size="small"
                sx={{ mt: 1.5, ml: { sm: 5.5 }, minHeight: 44 }}
                disabled={disabled}
                onClick={() => onChange({ open: true })}
                startIcon={<PresentationIcon name="reply" />}
            >
                Reply
            </Button>
        );
    }

    return (
        <Box
            component="form"
            onSubmit={async (event) => {
                event.preventDefault();
                if (sending.current || disabled) return;
                if (!isDiscussionText(text)) { onChange({ error: 'Write your reply first.' }); return; }
                sending.current = true;
                onChange({ error: null });
                try {
                    await onSend(text);
                } catch {
                    // The composing discussion owns error and draft state across row remounts.
                } finally {
                    sending.current = false;
                }
            }}
            sx={{ mt: 2, ml: { sm: 6 } }}
        >
            <TextField
                label="Your reply"
                multiline
                minRows={2}
                fullWidth
                autoFocus
                disabled={disabled}
                value={text}
                onChange={(event) => onChange({ text: event.target.value })}
                error={!!replyError}
                helperText={replyError}
            />
            <Box sx={{ display: 'flex', gap: 1, justifyContent: 'flex-end', mt: 1 }}>
                <Button variant="outlined" size="small" sx={{ minHeight: 44 }} onClick={() => onChange({ open: false })} disabled={disabled}>
                    Cancel
                </Button>
                <Button type="submit" variant="contained" size="small" sx={{ minHeight: 44 }} disabled={disabled || !isDiscussionText(text)}>
                    {disabled ? 'Posting…' : 'Post reply'}
                </Button>
            </Box>
        </Box>
    );
}

/** Relative labels use the server instant, never a fabricated post time. Local timer makes no API calls. */
export function discussionTime(createdAt: string, now = Date.now()) {
    const seconds = (Date.parse(createdAt.toUpperCase()) - now) / 1000;
    if (Math.abs(seconds) < 5) return 'Just now';
    const units = [[31536000, 'year'], [2592000, 'month'], [86400, 'day'], [3600, 'hour'], [60, 'minute'], [1, 'second']] as const;
    const [scale, unit] = units.find(([size]) => Math.abs(seconds) >= size) ?? units[units.length - 1];
    return new Intl.RelativeTimeFormat('en', { numeric: 'auto' }).format(Math.round(seconds / scale), unit);
}
export function discussionView(thread: DiscussionThread, now: number): DiscussionPostView {
    const post = (item: DiscussionThread | DiscussionThread['replies'][number]): DiscussionReplyView => ({
        id: item.id, authorId: item.authorId, author: item.authorDisplayName ?? '', role: item.authorRole === 'Instructor' ? 'Instructor' : 'Learner',
        mine: item.mine, body: item.content, createdAtLabel: discussionTime(item.createdAt, now),
    });
    return { ...post(thread), replies: thread.replies.map(post) };
}

/** Production adapter: only decoded CT30 rows, keyed by its composing Course/Lesson/session owner. */
interface LiveDiscussionProps { courseId: string; lessonId: string; lessonTitle: string; instructor?: boolean }
export function LiveDiscussion(props: LiveDiscussionProps) {
    const auth = useAuth();
    return <DiscussionOwner key={`${props.courseId}:${props.lessonId}:${auth.generation}`} {...props} />;
}
function DiscussionOwner({ courseId, lessonId, lessonTitle, instructor = false }: LiveDiscussionProps) {
    const state = useDiscussion(lessonId, 20, courseId);
    const [reportId, setReportId] = useState<string | null>(null), [receipt, setReceipt] = useState(false);
    const [now, setNow] = useState(Date.now);
    const reportTrigger = useRef<HTMLElement | null>(null);
    const mounted = useRef(false);
    useEffect(() => {
        if (reportId === null && reportTrigger.current?.isConnected && document.activeElement === document.body) {
            reportTrigger.current.focus(); reportTrigger.current = null;
        }
    }, [reportId]);
    useEffect(() => {
        mounted.current = true;
        const timer = window.setInterval(() => setNow(Date.now()), 30000);
        return () => { mounted.current = false; window.clearInterval(timer); };
    }, []);
    const blocked = !!state.pending || state.uncertain;
    return <>
        {state.pending && <Alert severity="info" sx={{ mb: 2 }} action={<Button onClick={state.stopWaiting}>Stop waiting</Button>}>
            A submission is pending. Stopping does not undo it.
        </Alert>}
        {state.uncertain && <Alert severity="warning" sx={{ mb: 2 }}>
            We couldn't confirm the submission. Refresh and inspect the questions before another explicit attempt.
            A report may already exist. The original submission may still finish.
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1 }}>
                <Button onClick={() => void state.refresh()} disabled={state.loading}>Refresh questions</Button>
                <Button onClick={state.allowAnotherAttempt} disabled={state.loading}>Allow another attempt</Button>
            </Box>
        </Alert>}
        <DiscussionPanel lessonTitle={lessonTitle} posts={state.threads.map(thread => discussionView(thread, now))}
            onAsk={state.askQuestion} onReply={state.replyToQuestion} canReply
            onReport={blocked ? undefined : (id, trigger) => { reportTrigger.current = trigger ?? null; setReportId(id); }} posting={blocked} loading={state.loading} error={state.error}
            onRetry={() => void state.refresh()} hasMore={state.hasMore} loadingMore={state.loadingMore}
            onLoadMore={() => void state.loadMore()} emptyMessage={instructor ? 'No questions on this lesson yet.' : undefined} />
        <ReportContentDialog key={reportId ?? 'closed'} open={reportId !== null} targetLabel="this post" busy={state.reporting}
            uncertain={state.uncertain} onAllowAnotherAttempt={state.allowAnotherAttempt} onStopWaiting={state.stopWaiting}
            onCancel={() => setReportId(null)} onSubmit={async reason => {
                if (!reportId) return;
                await state.submitPostReport(reportId, reason);
                if (mounted.current && state.isCurrent()) { setReportId(null); setReceipt(true); }
            }} />
        <Snackbar open={receipt} autoHideDuration={6000} onClose={() => setReceipt(false)}>
            <Alert severity="success" role="status" onClose={() => setReceipt(false)}>Thanks. An administrator will review this report.</Alert>
        </Snackbar>
    </>;
}
