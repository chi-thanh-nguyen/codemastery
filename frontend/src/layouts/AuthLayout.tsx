import type { ReactNode } from 'react';
import { useLayoutEffect, useRef, useState } from 'react';
import { Box, Typography } from '@mui/material';
import { Link, useInRouterContext } from 'react-router';
import { pathLine, radius, roles } from '../app/theme/theme';
import { BrandWordmark } from '../shared/components/BrandLogo';
import { ThemeControl } from '../shared/components/AppHeader';

export interface AuthLayoutProps { title?: string; subtitle?: string; notice?: ReactNode; children: ReactNode }

/** Split auth layout: ink brand panel + white form panel (DESIGN.md › S2). */
export function AuthLayout({ title = 'CodeMastery', subtitle = 'Mastery-based programming learning platform', notice, children }: AuthLayoutProps) {
    const surface = useRef<HTMLDivElement>(null);
    const brandRow = useRef<HTMLDivElement>(null);
    const [compact, setCompact] = useState(false);
    // Text-only resizing can change the wordmark without resizing its container.
    useLayoutEffect(() => {
        const row = brandRow.current;
        if (!row) return;
        const measure = () => setCompact(row.clientWidth <= 16 * Number.parseFloat(getComputedStyle(document.documentElement).fontSize));
        measure();
        if (typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(measure);
        observer.observe(row);
        const word = row.querySelector('[data-wordmark-measure]');
        if (word) observer.observe(word);
        return () => observer.disconnect();
    }, []);
    // A router link keeps the in-memory session; a plain anchor would reload the document.
    const routed = useInRouterContext();
    useLayoutEffect(() => {
        const element = surface.current;
        const blurInput = () => {
            const active = element?.ownerDocument.activeElement;
            if ((active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) && element?.contains(active)) active.blur();
        };
        window.addEventListener('pagehide', blurInput);
        return () => {
            // Dismiss native AutoFill while its input is still connected.
            blurInput();
            window.removeEventListener('pagehide', blurInput);
        };
    }, []);
    return <Box ref={surface} sx={{ minHeight: '100dvh', display: 'grid', bgcolor: roles.bg.frame,
        gridTemplateRows: { xs: 'auto 1fr', md: 'auto' }, gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 5fr) minmax(0, 7fr)' } }}>
        <Box sx={{ minWidth: 0, color: roles.text.onChrome, px: { xs: 3, sm: 5, lg: 8 }, py: { xs: 3, md: 6 }, display: 'flex', flexDirection: 'column', gap: 4, minHeight: { xs: 120, md: 'auto' },
            ...(compact && { '& [data-wordmark]': { position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)' } }) }}>
            <Box ref={brandRow} sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2 }}>
                <Box {...(routed ? { component: Link, to: '/' } : { component: 'a', href: import.meta.env.BASE_URL })} aria-label="CodeMastery home" sx={{ display: 'inline-flex', alignItems: 'center', gap: 1.25, color: 'inherit', textDecoration: 'none', alignSelf: 'flex-start',
                    minWidth: 44, minHeight: 44, justifyContent: 'center', borderRadius: `${radius.sm}px`, '&:focus-visible': { outline: `2px solid ${roles.focus.onChrome}`, outlineOffset: 4 } }}>
                    <BrandWordmark size={40} textSize="1.5rem" />
                </Box>
                <ThemeControl />
            </Box>
            <Box sx={{ display: { xs: 'none', md: 'flex' }, flexDirection: 'column', flex: 1, justifyContent: 'center', gap: 5, maxWidth: 440 }}>
                <Typography component="p" sx={{ fontSize: '2.5rem', fontWeight: 600, lineHeight: 1.1, letterSpacing: '-0.025em', textWrap: 'balance', hyphens: 'auto', overflowWrap: 'anywhere' }}>
                    Learn programming at the pace of what you actually know.
                </Typography>
                <BrandPath />
                <Typography sx={{ color: roles.text.onChromeMuted, maxWidth: '40ch' }}>
                    Courses follow one shared path. Quizzes show which skills you have mastered, and CodeMastery suggests the next step with a reason.
                </Typography>
            </Box>
        </Box>
        <Box component="main" id="main-content" tabIndex={-1} sx={{ bgcolor: roles.bg.surface, borderRadius: { xs: `${radius.lg}px ${radius.lg}px 0 0`, md: `${radius.xl}px 0 0 ${radius.xl}px` },
            minWidth: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', px: { xs: 3, sm: 5 }, py: { xs: 5, md: 8 } }}>
            <Box sx={{ minWidth: 0, width: '100%', maxWidth: 440,
                // The shared Auth action vocabulary keeps its labels complete at enlarged text sizes.
                '& .MuiButton-root': { maxWidth: '100%', whiteSpace: 'normal', overflowWrap: 'anywhere' },
                // Paint only the autofilled input's background; the frame/adornment already use bg.field.
                // Native decoration, editing and MUI's autofill recognition remain browser-owned.
                '& .MuiOutlinedInput-input:is(:autofill, :-webkit-autofill)': {
                    boxShadow: `inset 0 0 0 100px ${roles.bg.field}`, WebkitTextFillColor: roles.text.primary, caretColor: roles.accent.caret,
                    '&.Mui-disabled': { boxShadow: `inset 0 0 0 100px ${roles.bg.fieldDisabled}`, WebkitTextFillColor: roles.text.disabled },
                    '@media (forced-colors: active)': { boxShadow: 'none', WebkitTextFillColor: 'CanvasText', caretColor: 'CanvasText',
                        '&.Mui-disabled': { boxShadow: 'none', WebkitTextFillColor: 'GrayText' } },
                } }}>
                <Typography variant="h1" sx={!subtitle ? { mb: 3 } : undefined}>{title}</Typography>
                {subtitle && <Typography sx={{ mt: 1.5, mb: 4, color: 'text.secondary' }}>{subtitle}</Typography>}
                {notice && <Box sx={{ mb: 3 }}>{notice}</Box>}
                {children}
            </Box>
        </Box>
    </Box>;
}

/** Crisp vector echo of the logo's three linked skill nodes. Decorative. */
function BrandPath() {
    return <Box component="svg" aria-hidden viewBox="0 0 320 120" sx={{ width: '100%', maxWidth: 320, height: 'auto', display: 'block' }}>
        <path d="M24 92 H120 Q148 92 160 64 Q172 36 200 36 H296" fill="none" stroke={roles.accent.path} strokeWidth="2" strokeDasharray={pathLine.dasharray} strokeLinecap="round" />
        <circle cx="24" cy="92" r="12" fill={roles.tone.mint.strong} />
        <path d="m18 92 4.5 4.5L31 88" fill="none" stroke={roles.text.onStrong} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="160" cy="64" r="14" fill={roles.accent.link} />
        <circle cx="160" cy="64" r="20" fill="none" stroke={roles.accent.progress} strokeOpacity=".35" strokeWidth="4" />
        <circle cx="296" cy="36" r="11" fill="none" stroke={roles.text.onChromeMuted} strokeWidth="2" />
    </Box>;
}
