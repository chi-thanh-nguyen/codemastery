import { useEffect, useState } from 'react';
import { Alert, Box, Button, FormControlLabel, Skeleton, Switch, TextField, Typography } from '@mui/material';
import { Tile } from '../../../../shared/components/Tile';
import { ConfirmDialog } from '../../../../shared/components/ConfirmDialog';
import type { ReadinessCheck } from '../types/skillGraphTypes';
import { roles } from '../../../../app/theme/theme';
import { settingsDraft, useAdaptiveSettings } from '../hooks/useAdaptiveSettings';
import type { SettingsDraft } from '../hooks/useAdaptiveSettings';
import { useCourseEditorContext } from '../../course-management/hooks/useCourseEditor';

const guidance = [
    'Every published lesson must be mapped to at least one skill.',
    'Every skill must have at least the configured minimum number of questions.',
    'The skill graph must be valid and acyclic.',
    'The course must have at least one skill and one published lesson.',
];
function Requirements() {
    return <Box component="section" aria-label="Adaptive mode requirements">
        <Typography variant="h4" component="h3">Requirements to enable adaptive mode</Typography>
        <Box component="ul" sx={{ pl: 3, my: 1, display: 'grid', gap: 1 }}>{guidance.map(text => <li key={text}>{text}</li>)}</Box>
        <Typography variant="body2" color="text.secondary">The server checks these requirements when you save. This list does not indicate current readiness.</Typography>
    </Box>;
}

/** Preview-only presentation; fixtures never determine production eligibility. */
export function AdaptiveSettingsPanel({ enabled, onToggle }: { checks: ReadinessCheck[]; enabled: boolean; onToggle: (next: boolean) => void }) {
    return <Tile padding={{ xs: 3, sm: 4 }} sx={{ maxWidth: 760 }}>
        <Typography variant="h3" component="h2">Adaptive mode</Typography>
        <Typography sx={{ mt: 1, color: 'text.secondary', maxWidth: '62ch' }}>When adaptive mode is on, quiz results update each learner's skill states and CodeMastery recommends the next step with a reason. Course order stays the same.</Typography>
        <Box sx={{ mt: 3 }}><Requirements /></Box>
        <Box sx={{ mt: 3, pt: 3, borderTop: `1px solid ${roles.line.hairline}` }}>
            <FormControlLabel control={<Switch checked={enabled} onChange={(event) => onToggle(event.target.checked)} />} label={<Typography sx={{ fontWeight: 600 }}>Adaptive mode {enabled ? 'on' : 'off'}</Typography>} />
        </Box>
    </Tile>;
}

const fields: { key: Exclude<keyof SettingsDraft, 'adaptiveEnabled'>; label: string }[] = [
    { key: 'weakNumerator', label: 'Weak below numerator' }, { key: 'weakDenominator', label: 'Weak below denominator' },
    { key: 'masteredNumerator', label: 'Mastered at or above numerator' }, { key: 'masteredDenominator', label: 'Mastered at or above denominator' },
    { key: 'minimumQuestionsPerSkill', label: 'Minimum questions per skill' },
];
export function ProductionAdaptiveSettingsPanel({ courseId, onDirty }: { courseId: string; onDirty: (dirty: boolean) => void }) {
    const ctx = useCourseEditorContext();
    const localSettings = useAdaptiveSettings(ctx?.adaptiveSettings ? null : courseId);
    const settings = ctx?.adaptiveSettings ?? localSettings;
    useEffect(() => { settings.activate(); return settings.leave; }, [settings.activate, settings.leave]);
    const [confirmReload, setConfirmReload] = useState(false);
    useEffect(() => {
        onDirty(settings.dirty); ctx?.setTabDirty(settings.dirty);
        return () => { onDirty(false); ctx?.setTabDirty(false); };
    }, [settings.dirty, onDirty, ctx?.setTabDirty]);
    useEffect(() => {
        const warn = (event: BeforeUnloadEvent) => { if (settings.dirty || settings.phase === 'saving') { event.preventDefault(); event.returnValue = ''; } };
        window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn);
    }, [settings.dirty, settings.phase]);
    const editable = ['ready', 'validation', 'refusal'].includes(settings.phase) && !settings.blocked;
    const loading = ['loading', 'saved-refreshing', 'saving'].includes(settings.phase) || !!settings.review && !settings.snapshot && !['load-failed', 'no-access', 'session-ended'].includes(settings.phase);
    const notice = settings.phase === 'no-access' ? 'You no longer have access to these settings.'
        : settings.phase === 'session-ended' ? 'Your session has ended. Sign in again.'
        : settings.phase === 'saved-refresh-failed' ? "Settings saved, but the current values couldn't be loaded."
        : settings.phase === 'load-failed' ? "Settings couldn't be loaded. Reload settings before saving."
        : settings.phase === 'saving' ? 'Saving settings…'
        : settings.phase === 'saved-refreshing' ? 'Settings saved. Refreshing current values…'
        : settings.review === 'conflict' ? 'These settings were changed elsewhere.'
        : settings.review === 'out-of-date' ? 'Your copy of these settings is out of date.'
        : settings.review === 'unknown' ? "We couldn't confirm whether your settings were saved. Review current values before another deliberate save."
        : settings.message;
    const current = settings.snapshot ? settingsDraft(settings.snapshot.body) : null;
    return <Tile padding={{ xs: 2, sm: 4 }} sx={{ maxWidth: 860, minWidth: 0 }}>
        <Box component="form" noValidate sx={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr)', minWidth: 0, overflowWrap: 'anywhere', gap: 3 }} onSubmit={event => { event.preventDefault(); void settings.save(); }}>
            <Box><Typography variant="h3" component="h3">Adaptive mode</Typography>
                <Typography sx={{ mt: 1 }} color="text.secondary">Learners are classified from their latest quiz evidence for each skill.</Typography></Box>
            {notice && <Alert role={['validation', 'refusal', 'load-failed', 'saved-refresh-failed', 'no-access'].includes(settings.phase) ? 'alert' : 'status'} severity={['validation', 'refusal', 'load-failed', 'no-access'].includes(settings.phase) ? 'error' : 'info'}>{notice}</Alert>}
            {settings.phase === 'loading' && <Typography role="status">Loading settings…</Typography>}
            {!settings.draft && loading && <Box aria-hidden="true" sx={{ display: 'grid', gap: 2 }}>{fields.map(field => <Skeleton key={field.key} variant="rounded" height={56} />)}</Box>}
            {settings.draft && <>
                <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'minmax(0,1fr)', sm: 'repeat(2,minmax(0,1fr))' } }}>
                    {fields.map(field => <TextField key={field.key} sx={{ minWidth: 0, '& label': { whiteSpace: 'normal' } }} label={field.label} required value={settings.draft![field.key]}
                        disabled={!editable} slotProps={{ htmlInput: { inputMode: 'numeric', pattern: '[0-9]*' } }}
                        onChange={event => settings.edit({ ...settings.draft!, [field.key]: event.target.value })} />)}
                </Box>
                <Typography variant="body2" color="text.secondary">Enter each threshold as a positive fraction at most one, with Weak below less than Mastered at or above. Thresholds can change only before submitted quiz evidence or mastery records exist.</Typography>
                <FormControlLabel label="Adaptive mode" control={<Switch checked={settings.draft.adaptiveEnabled} disabled={!editable} onChange={event => settings.edit({ ...settings.draft!, adaptiveEnabled: event.target.checked })} />} />
            </>}
            {settings.review && current && settings.draft && <Box component="section" aria-label="Compare settings" sx={{ display: 'grid', gap: 1.5 }}>
                <Typography variant="h4" component="h4">Review your changes</Typography>
                <Box component="dl" sx={{ m: 0, display: 'grid', gap: 1 }}>
                    {[{ key: 'adaptiveEnabled' as const, label: 'Adaptive mode' }, ...fields].map(field => <Box key={field.key} sx={{ display: 'grid', gap: .5, overflowWrap: 'anywhere' }}>
                        <Typography component="dt" sx={{ fontWeight: 600 }}>{field.label}</Typography>
                        <Typography component="dd" sx={{ m: 0 }}>Your draft: {String(settings.draft![field.key]) || 'Not configured'} · Current: {String(current[field.key]) || 'Not configured'}</Typography>
                    </Box>)}
                </Box>
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}><Button variant="outlined" onClick={() => settings.reconcile(false)}>Use current values</Button><Button variant="outlined" onClick={() => settings.reconcile(true)}>Keep my changes</Button></Box>
            </Box>}
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                <Button type="submit" variant="contained" disabled={!editable || !settings.snapshot || !!settings.review || !settings.dirty}>Save settings</Button>
                <Button variant="outlined" disabled={loading || ['no-access', 'session-ended'].includes(settings.phase)} onClick={() => settings.dirty && !settings.review && !settings.acknowledged ? setConfirmReload(true) : settings.reload()}>Reload settings</Button>
            </Box>
            <Requirements />
        </Box>
        <ConfirmDialog open={confirmReload} title="Reload settings?" message="Your unsaved changes will be replaced by the current settings." confirmLabel="Reload settings" onCancel={() => setConfirmReload(false)} onConfirm={() => { setConfirmReload(false); settings.reload(); }} />
    </Tile>;
}
