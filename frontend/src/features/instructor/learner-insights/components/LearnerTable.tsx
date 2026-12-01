import { Box, Tooltip, Typography } from '@mui/material';
import { Link } from 'react-router';
import { DataTable } from '../../../../shared/components/DataTable';
import type { TableSort } from '../../../../shared/components/DataTable';
import { EmptyView } from '../../../../shared/components/StatusViews';
import { ProgressLine, CircleAction, CircleAffordance } from '../../../../shared/components/Tile';
import { focusRing } from '../../../../app/theme/theme';
import { MasteryTag, RecommendationTag, StatusPill, masteryOrder } from '../../../../shared/components/StatusPill';
import type { LearnerRow } from '../types/learnerInsightsTypes';

export function LearnerTable({ rows, onOpen, sort }: { rows: LearnerRow[]; onOpen: (id: string) => void; sort?: TableSort }) {
    void sort; // Preview callers retain their presentation API; production has no page-local sorting.
    return <LiveLearnerTable rows={rows} onOpen={onOpen} />;
}

/** Live S22 Learner Table (DESIGN.md r12): Membership pill, Progress, Mastery counts, Latest recommendation (no Latest score column). */
export function LiveLearnerTable({ rows, onOpen, learnerHref }: { rows: LearnerRow[]; onOpen: (id: string) => void; learnerHref?: (id: string) => string }) {
    return (
        <DataTable
            label="Learners"
            rows={rows}
            getRowId={(row) => row.id}
            empty={
                <EmptyView
                    icon="users"
                    title="No enrolled learners yet"
                    message="Learners appear here after they enroll in this course."
                />
            }
            columns={[
                {
                    key: 'name',
                    header: 'Learner',
                    primary: true,
                    render: (row) => <Typography sx={{ fontWeight: 600 }}>{row.name}</Typography>,
                },
                {
                    key: 'membership',
                    header: 'Membership',
                    render: (row) => (
                        <StatusPill size="tag" tone={row.membershipStatus === 'completed' ? 'mint' : 'neutral'}>
                            {row.membershipStatus === 'completed' ? 'Completed' : 'Active'}
                        </StatusPill>
                    ),
                },
                {
                    key: 'progress',
                    header: 'Progress',
                    width: 240,
                    render: (row) => (
                        <ProgressLine
                            completed={row.progress.completed}
                            total={row.progress.total}
                            percent={row.progress.percent}
                            label={`${row.name} progress`}
                        />
                    ),
                },
                {
                    key: 'mastery',
                    header: 'Mastery',
                    render: (row) => (
                        <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
                            {masteryOrder.map((state) => (
                                <Box key={state} sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.5 }}>
                                    <MasteryTag state={state} />
                                    <span className="cm-tabular">{row.mastery[state]}</span>
                                </Box>
                            ))}
                        </Box>
                    ),
                },
                {
                    key: 'recommendation',
                    header: 'Latest recommendation',
                    render: (row) =>
                        row.lastRecommendation ? (
                            <Box sx={{ display: 'grid', gap: 0.25 }}>
                                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                                    <RecommendationTag type={row.lastRecommendation.type} />
                                    <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                                        {row.lastRecommendation.atLabel}
                                    </Typography>
                                </Box>
                                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                                    History marker (unfiltered)
                                </Typography>
                            </Box>
                        ) : (
                            '—'
                        ),
                },
            ]}
            actions={(row) => learnerHref ? <Tooltip title={`Open ${row.name}`}>
                <Box component={Link} to={learnerHref(row.id)} aria-label={`Open ${row.name}`}
                    sx={{ display: 'inline-flex', borderRadius: '50%', '&:focus-visible': focusRing }}>
                    <CircleAffordance icon="arrow-right" emphasis="primary" />
                </Box>
            </Tooltip> : <CircleAction label={`Open ${row.name}`} icon="arrow-right" variant="ink" onClick={() => onOpen(row.id)} />}
        />
    );
}
