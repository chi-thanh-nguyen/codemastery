import type { ReactNode } from 'react';
import { Box, Button, Typography } from '@mui/material';
import { Link } from 'react-router';
import { BrandWordmark } from '../../../shared/components/BrandLogo';
import { PresentationIcon } from '../../../shared/components/PresentationIcon';
import type { PresentationIconName } from '../../../shared/components/PresentationIcon';
import { ThemeControl } from '../../../shared/components/AppHeader';
import { presentationTokens, radius, roles } from '../../../app/theme/theme';

export interface LandingPageProps {
    /** The labelled example Mastery Map illustration, composed by the caller (lazily loaded in production). */
    exampleMap: ReactNode;
}

const steps: { icon: PresentationIconName; title: string; body: string }[] = [
    { icon: 'quiz', title: 'Start with a short diagnostic', body: "Skip what you already know. Or start from the beginning — the course order stays the same either way." },
    { icon: 'book', title: 'Learn in course order', body: 'Lessons, practice quizzes and assignments from your instructor, in one shared path.' },
    { icon: 'map', title: 'See your skills and the next step', body: 'Quizzes update each skill as Unknown, Learning, Mastered or Weak. Every recommendation says why.' },
];

const onChrome = { '&& :focus-visible:not([tabindex="-1"]), && .Mui-focusVisible': { outline: `2px solid ${roles.focus.onChrome}`, outlineOffset: 2 } };

const headerSx = { display: 'flex', alignItems: 'center', gap: { xs: 1, sm: 2 }, px: { xs: 2, sm: 4 }, minHeight: { xs: 64, sm: 80 }, flexWrap: 'wrap', py: 1, boxSizing: 'border-box', maxWidth: 1440, mx: 'auto' } as const;

/**
 * The landing page while the ADR014 restore runs (S25, F2): the same ink header with the lockup and
 * the Theme button, no sign-in actions, and the "Restoring your session…" line. The page waits
 * instead of showing public actions that a restored session would replace a moment later.
 */
export function LandingRestoringView() {
    return <Box sx={{ bgcolor: roles.bg.frame, minHeight: '100dvh', ...onChrome }}>
        <Box component="header" sx={headerSx}>
            <BrandWordmark size={presentationTokens.brandMark} hideTextBelow={360} />
            <Box sx={{ flex: 1 }} />
            <ThemeControl />
        </Box>
        <Box component="main" id="main-content" tabIndex={-1} sx={{ px: { xs: 2, sm: 4 }, pt: { xs: 6, md: 10 }, maxWidth: 1440, mx: 'auto' }}>
            <Typography role="status" sx={{ color: roles.chrome.muted }}>Restoring your session…</Typography>
        </Box>
    </Box>;
}

/** S25 only: project identity and real destinations, without implying institutional sponsorship. */
export function LandingFooter() {
    const linkSx = { display: 'inline-flex', alignItems: 'center', minHeight: 44, color: roles.chrome.muted,
        textDecoration: 'none', '&:hover': { color: roles.text.onChrome, textDecoration: 'underline' } };
    return <Box component="footer" aria-label="About CodeMastery" sx={{ color: roles.text.onChrome, ...onChrome }}>
        <Box sx={{ maxWidth: 1440, mx: 'auto', px: { xs: 2, sm: 4 }, pt: 5, pb: 3, boxSizing: 'border-box' }}>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))', md: 'minmax(0, 2fr) repeat(2, minmax(0, 1fr))' }, columnGap: 6, rowGap: 3 }}>
                <Box sx={{ minWidth: 0, gridColumn: { sm: '1 / -1', md: 'auto' } }}>
                    <BrandWordmark size={32} />
                    <Typography variant="body2" sx={{ mt: 2, color: roles.chrome.muted, maxWidth: '48ch' }}>Mastery-based programming learning, with course lessons, practice and explained recommendations.</Typography>
                    <Typography variant="body2" sx={{ mt: 1, color: roles.chrome.muted, maxWidth: '48ch' }}>A Software Engineering project developed at Ho Chi Minh City University of Technology (HCMUT).</Typography>
                </Box>
                <Box component="nav" aria-label="Platform">
                    <Typography component="h2" variant="body1" sx={{ fontWeight: 600, mb: 1 }}>Platform</Typography>
                    <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
                        {[['Catalogue', '/courses'], ['Sign in', '/login'], ['Create account', '/register']].map(([label, href]) =>
                            <Box component="li" key={href}><Box component={Link} to={href} sx={linkSx}>{label}</Box></Box>)}
                    </Box>
                </Box>
                <Box component="nav" aria-label="Project">
                    <Typography component="h2" variant="body1" sx={{ fontWeight: 600, mb: 1 }}>Project</Typography>
                    <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
                        {[['GitHub repository', 'https://github.com/chi-thanh-nguyen/codemastery'],
                            ['Documentation', 'https://github.com/chi-thanh-nguyen/codemastery/tree/main/docs'],
                            ['Source code license', 'https://github.com/chi-thanh-nguyen/codemastery/blob/main/LICENSE']].map(([label, href]) =>
                            <Box component="li" key={href}><Box component="a" href={href} rel="noopener noreferrer" sx={linkSx}>{label}</Box></Box>)}
                    </Box>
                </Box>
            </Box>
            <Box sx={{ mt: 3, pt: 2, borderTop: `1px solid ${roles.chrome.raised}`, display: 'flex', flexWrap: 'wrap', gap: 1, justifyContent: 'space-between' }}>
                <Typography variant="caption" sx={{ color: roles.chrome.muted }}>© 2026 CodeMastery contributors. Source code: MIT.</Typography>
                <Typography variant="caption" sx={{ color: roles.chrome.muted }}>Learning materials and third-party assets retain their own licenses.</Typography>
            </Box>
        </Box>
    </Box>;
}

/**
 * S25 Public landing page at `/` for visitors without a session. Public navigation:
 * Catalogue, Sign in and Create account. No testimonials, statistics or logos.
 */
export function LandingPage({ exampleMap }: LandingPageProps) {
    return <Box sx={{ bgcolor: roles.bg.frame, minHeight: '100dvh', ...onChrome }}>
        <Box component="a" className="cm-skip-link" href="#main-content" sx={{ position: 'absolute', left: 16, top: -64, zIndex: 10, px: 2, py: 1.25, borderRadius: `${radius.sm}px`, bgcolor: roles.control.onChrome.background, color: roles.control.onChrome.text, fontWeight: 600,
            '&:focus': { top: 12 } }}>Skip to main content</Box>
        <Box component="header" sx={headerSx}>
            <BrandWordmark size={presentationTokens.brandMark} hideTextBelow={360} />
            <Box component="nav" aria-label="Main navigation" sx={{ display: { xs: 'none', md: 'flex' }, alignItems: 'center' }}>
                <Button component={Link} to="/courses" variant="text" color="inherit" sx={{ color: roles.text.onChrome }}>Catalogue</Button>
            </Box>
            <Box sx={{ ml: 'auto', display: 'flex', alignItems: 'center', gap: { xs: .5, sm: 1.5 } }}>
                <ThemeControl />
                <Button component={Link} to="/login" variant="text" color="inherit" sx={{ color: roles.text.onChrome, px: { xs: 1.25, sm: 2 } }}>Sign in</Button>
                <Button component={Link} to="/register" variant="contained" color="onChrome" size="small" sx={{ display: { xs: 'none', sm: 'inline-flex' } }}>Create account</Button>
            </Box>
        </Box>
        <Box component="main" id="main-content" tabIndex={-1}>
            <Box component="section" aria-labelledby="landing-title" sx={{ px: { xs: 2, sm: 4 }, pt: { xs: 6, md: 10 }, pb: { xs: 8, md: 12 }, maxWidth: 1440, mx: 'auto', color: roles.text.onChrome,
                display: 'grid', gap: 6, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 5fr) minmax(0, 6fr)' }, alignItems: 'center' }}>
                <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                    <Typography id="landing-title" component="h1" variant="display">Learn programming at the pace of what you actually know.</Typography>
                    <Typography sx={{ mt: 3, color: roles.chrome.muted, fontSize: '1.125rem', maxWidth: '46ch' }}>CodeMastery is a course-based platform for first programming courses. Quizzes show which skills you have mastered, and the next step comes with a reason.</Typography>
                    <Box sx={{ mt: 5, display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
                        <Button component={Link} to="/courses" variant="contained" color="onChrome">Browse courses</Button>
                        <Button component={Link} to="/register" variant="outlined" color="onChrome">Create account</Button>
                    </Box>
                </Box>
                <Box sx={{ minWidth: 0, bgcolor: roles.bg.canvas, borderRadius: `${radius.xl}px`, p: { xs: 1.5, sm: 2.5 }, color: roles.text.primary }}>{exampleMap}</Box>
            </Box>
            <Box sx={{ bgcolor: roles.bg.canvas, borderRadius: { xs: `${radius.lg}px ${radius.lg}px 0 0`, sm: `${radius.xl}px ${radius.xl}px 0 0` }, px: { xs: 2, sm: 4 }, py: { xs: 6, md: 10 } }}>
                {/* Same content edges and column split as the hero (1440 px less its 32 px padding; 5fr / 6fr from
                    1200 px), so the steps sit under the headline and "For instructors" under the example map. */}
                <Box sx={{ maxWidth: 1440 - 64, mx: 'auto', display: 'grid', columnGap: 6, rowGap: 8, alignItems: 'start',
                    gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 5fr) minmax(0, 6fr)' } }}>
                    <Box>
                        <Typography component="h2" variant="h2" sx={{ mb: 4, maxWidth: '24ch' }}>How a course works</Typography>
                        <Box component="ol" aria-label="How a course works" sx={{ listStyle:'none', m:0, p:0 }}>
                            {steps.map((step, index) => <Box component="li" key={step.title} sx={{ position:'relative', display:'grid', gridTemplateColumns:'36px minmax(0, 1fr)', columnGap:2, pb:index===steps.length-1?0:3 }}>
                                {index < steps.length-1 && <Box aria-hidden sx={{ position:'absolute', left:17, top:36, bottom:0, width:2, bgcolor:roles.line.hairline }} />}
                                <Box aria-hidden sx={{ position:'relative', zIndex:1, width:36, height:36, borderRadius:'50%', bgcolor:roles.bg.fill, color:roles.accent.link, display:'grid', placeItems:'center' }}><PresentationIcon name={step.icon} sx={{ fontSize:20 }} /></Box>
                                <Box sx={{ pt:.5, minWidth:0 }}><Typography component="h3" variant="h3">{step.title}</Typography>
                                    <Typography sx={{ mt:1, color:'text.secondary', maxWidth:'56ch' }}>{step.body}</Typography></Box>
                            </Box>)}
                        </Box>
                    </Box>
                    <Box component="section" aria-labelledby="landing-instructors">
                        <Typography id="landing-instructors" component="h2" variant="h2">For instructors</Typography>
                        <Box component="ul" sx={{ listStyle:'none', m:0, mt:4, p:0, display:'grid', gap:3 }}>
                            {[
                                ['Design your course', 'Build chapters and lessons, add learning materials, and connect course skills and prerequisites.'],
                                ['Assess understanding', 'Create skill-tagged quizzes and file-submission assignments, then grade work and give feedback.'],
                                ['Follow learner progress', 'Review course completion, skill mastery and recommendation history for each learner.'],
                            ].map(([title, body]) => <Box component="li" key={title}><Typography component="h3" variant="h3">{title}</Typography>
                                <Typography sx={{ mt:1, color:'text.secondary', maxWidth:'52ch' }}>{body}</Typography></Box>)}
                        </Box>
                        <Box component={Link} to="/login" sx={{ display:'inline-flex', alignItems:'center', minHeight:44, mt:2, color:roles.accent.link, textUnderlineOffset:'3px' }}>Already an instructor? Sign in</Box>
                    </Box>
                </Box>
            </Box>
        </Box>
        <LandingFooter />
    </Box>;
}
