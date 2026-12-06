import type { ReactNode } from 'react';
import { Box, Button, Link as TextLink, Typography } from '@mui/material';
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
    { icon: 'quiz', title: 'Choose your starting point', body: "If your course offers a diagnostic and you are eligible, take it or start from the beginning. The canonical course order stays the same." },
    { icon: 'book', title: 'Learn in course order', body: 'Lessons, practice quizzes and assignments from your instructor, in one shared path.' },
    { icon: 'map', title: 'See your skills and the next step', body: 'On adaptive-enabled courses, submitted quizzes update skill mastery. Recommendations explain why a lesson is suggested.' },
];

const onChrome = { '&& :focus-visible:not([tabindex="-1"]), && .Mui-focusVisible': { outline: `2px solid ${roles.focus.onChrome}`, outlineOffset: 2 } };

const headerSx = { display: 'flex', alignItems: 'center', gap: { xs: 1, sm: 2 }, px: { xs: 2, sm: 4 }, minHeight: { xs: 64, sm: 80 }, flexWrap: 'wrap', py: 1, boxSizing: 'border-box', maxWidth: 1440, mx: 'auto' } as const;

/**
 * The landing page while the ADR014 restore runs (S25, F2): the same ink header with the lockup and
 * the Theme button, no sign-in actions, and the "Restoring your session…" line. The page waits
 * instead of showing public actions that a restored session would replace a moment later.
 */
export function LandingRestoringView() {
    return <Box sx={{ bgcolor: roles.bg.frame, minHeight: '100dvh' }}>
        <Box component="header" sx={{ ...headerSx, ...onChrome }}>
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
    return <Box sx={{ bgcolor: roles.bg.frame, minHeight: '100dvh' }}>
        <Box component="a" className="cm-skip-link" href="#main-content" sx={{ position: 'absolute', left: 16, top: -64, zIndex: 10, px: 2, py: 1.25, borderRadius: `${radius.sm}px`, bgcolor: roles.control.onChrome.background, color: roles.control.onChrome.text, fontWeight: 600,
            '&:focus': { top: 12 } }}>Skip to main content</Box>
        <Box component="header" sx={{ ...headerSx, ...onChrome }}>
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
            <Box component="section" aria-labelledby="landing-title" sx={{ px: { xs: 2, sm: 4 }, pt: { xs: 5, md: 8 }, pb: { xs: 6, md: 10 }, maxWidth: 1440, mx: 'auto', color: roles.text.onChrome,
                display: 'grid', gap: { xs: 4, md: 6 }, gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 5fr) minmax(0, 6fr)' }, alignItems: 'center' }}>
                <Box sx={{ minWidth: 0, overflowWrap: 'anywhere', ...onChrome }}>
                    <Typography id="landing-title" component="h1" variant="display" sx={{ maxWidth: '24ch', textWrap: 'balance' }}>Learn programming at the pace of what you actually know.</Typography>
                    <Typography sx={{ mt: 3, color: roles.chrome.muted, fontSize: '1.125rem', maxWidth: '46ch' }}>Structured programming courses, with lessons, practice and assessments in one place. On adaptive-enabled courses, quiz evidence updates skill mastery and informs explained guidance.</Typography>
                    <Box sx={{ mt: 3, display: 'flex', gap: 1.5, flexWrap: 'wrap' }}>
                        <Button component={Link} to="/courses" variant="contained" color="onChrome" endIcon={<PresentationIcon name="arrow-right" />}>Browse courses</Button>
                        <Button component={Link} to="/register" variant="text" color="inherit" sx={{ display: { xs: 'inline-flex', sm: 'none' }, color: roles.text.onChrome }}>Create account</Button>
                    </Box>
                </Box>
                <Box sx={{ minWidth: 0, bgcolor: roles.bg.canvas, borderRadius: `${radius.xl}px`, p: { xs: 2, sm: 3 }, color: roles.text.primary }}>{exampleMap}</Box>
            </Box>
            <Box sx={{ bgcolor: roles.bg.canvas, borderRadius: { xs: `${radius.lg}px ${radius.lg}px 0 0`, sm: `${radius.xl}px ${radius.xl}px 0 0` }, px: { xs: 2, sm: 4 }, py: { xs: 6, md: 10 } }}>
                {/* Shared content edges keep the process and instructor workspace aligned with the hero. */}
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
                        <Box sx={{ mt: 4, bgcolor: roles.bg.surface, borderRadius: `${radius.lg}px`, p: { xs: 2.5, sm: 3.5 } }}>
                            <Typography component="h3" variant="h3">Design your course</Typography>
                            <Typography sx={{ mt: 1, color: 'text.secondary', maxWidth: '52ch' }}>Bring chapters, lessons and learning materials together. Connect course skills and prerequisites to make the learning path clear.</Typography>
                            <Box sx={{ mt: 3, pt: 3, borderTop: `1px solid ${roles.line.hairline}`, display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', sm: 'repeat(2, minmax(0, 1fr))' }, gap: 3 }}>
                                <Box>
                                    <Typography component="h3" variant="h4">Assess understanding</Typography>
                                    <Typography sx={{ mt: 1, color: 'text.secondary' }}>Create skill-tagged quizzes and file-submission assignments. Grade work and give feedback.</Typography>
                                </Box>
                                <Box>
                                    <Typography component="h3" variant="h4">Follow learner progress</Typography>
                                    <Typography sx={{ mt: 1, color: 'text.secondary' }}>Review course completion, skill mastery and recommendation history for each learner.</Typography>
                                </Box>
                            </Box>
                            <TextLink component={Link} to="/login" sx={{ display: 'inline-flex', alignItems: 'center', minHeight: 44, mt: 3, fontWeight: 600 }}>Already an instructor? Sign in<PresentationIcon name="arrow-right" sx={{ ml: 1, fontSize: 18 }} /></TextLink>
                        </Box>
                    </Box>
                </Box>
            </Box>
        </Box>
        <LandingFooter />
    </Box>;
}
