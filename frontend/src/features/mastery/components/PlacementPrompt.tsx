import { Box, Button, Typography } from '@mui/material';
import { Link } from 'react-router';
import { PresentationIcon } from '../../../shared/components/PresentationIcon';
import { radius, roles } from '../../../app/theme/theme';

export interface PlacementPromptProps { onStart: () => void; onSkip: () => void; busy?: boolean; startHref?: string; skipHref?: string }

/** US-03 offer for an enrolled learner without mastery data. Skipping starts the default path. */
export function PlacementPrompt({ onStart, onSkip, busy, startHref, skipHref }: PlacementPromptProps) {
    return <Box component="section" aria-labelledby="placement-title" sx={{ bgcolor: roles.tone.lilac.tint, borderRadius: `${radius.lg}px`, p: { xs: 2.5, sm: 3 }, display: 'flex', gap: 2, alignItems: 'flex-start', flexWrap: 'wrap', mb: 4 }}>
        <PresentationIcon name="quiz" sx={{ fontSize: 24, color: roles.tone.lilac.strong, mt: .25 }} />
        <Box sx={{ flex: '1 1 320px', minWidth: 0 }}>
            <Typography variant="h4" component="h2" id="placement-title">Take a short placement diagnostic</Typography>
            <Typography sx={{ mt: .5, color: roles.text.strongSecondary }}>CodeMastery uses it to mark what you already know, so the course can count those lessons as complete.</Typography>
        </Box>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, alignSelf: 'center' }}>
            {/* Secondary: the course title row keeps the page's one primary action (Start or Resume course). */}
            {startHref ? <Button component={Link} to={startHref} variant="outlined" disabled={busy}>Start diagnostic</Button> : <Button variant="outlined" onClick={onStart} disabled={busy}>Start diagnostic</Button>}
            {skipHref ? <Button component={Link} to={skipHref} variant="text" color="inherit" disabled={busy} sx={{ color: roles.text.primary }}>Skip and start from the beginning</Button> : <Button variant="text" color="inherit" onClick={onSkip} disabled={busy} sx={{ color: roles.text.primary }}>Skip and start from the beginning</Button>}
        </Box>
    </Box>;
}
