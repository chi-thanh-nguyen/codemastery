import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Box, ButtonBase, Tooltip, Typography } from '@mui/material';
import { highlightCode, syntaxSx } from './codeHighlight';
import { PresentationIcon } from './PresentationIcon';
import { codeFontStack, radius, roles } from '../../app/theme/theme';

/** Code panel (DESIGN.md › Code and Markdown content). Syntax spans only; nothing is executed. */
export function CodeBlock({ code, caption, language }: { code: string; caption?: string; language?: string }) {
    const highlighted = useMemo(() => highlightCode(code, language), [code, language]);
    const [copied, setCopied] = useState(false), [busy, setBusy] = useState(false);
    const [message, setMessage] = useState(''), [failed, setFailed] = useState(false);
    const sample = useRef<HTMLPreElement>(null), operation = useRef<{ showFeedback: boolean } | null>(null);
    useLayoutEffect(() => {
        operation.current = null; setCopied(false); setBusy(false); setMessage(''); setFailed(false);
        return () => { operation.current = null; };
    }, [code]);
    async function copy() {
        if (operation.current) return;
        const receipt = { showFeedback: true }; operation.current = receipt;
        setCopied(false); setBusy(true); setMessage(''); setFailed(false);
        try {
            if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
            await navigator.clipboard.writeText(code);
            if (operation.current !== receipt) return;
            // Dismissal belongs to this receipt even if focus returns before it settles.
            setCopied(receipt.showFeedback);
            setMessage('Code copied to clipboard.');
        } catch {
            if (operation.current !== receipt) return;
            setFailed(true); setMessage("Couldn't copy the code. Select it and copy it manually, or try again.");
        } finally {
            if (operation.current === receipt) { operation.current = null; setBusy(false); }
        }
    }
    const selectCode = () => {
        const element = sample.current, selection = window.getSelection();
        if (!element || !selection) return;
        element.focus({ preventScroll: true });
        const range = document.createRange(); range.selectNodeContents(element);
        selection.removeAllRanges(); selection.addRange(range);
        setMessage('Code selected. Press Ctrl+C or Command+C to copy.');
    };
    const dismissFeedback = () => {
        if (operation.current) operation.current.showFeedback = false;
        setCopied(false);
    };
    return <Box component="figure" sx={{ m: 0, my: 3, minWidth: 0, maxWidth: '100%' }}>
        <Box sx={{ position: 'relative', bgcolor: roles.bg.code, borderRadius: `${radius.sm}px`, color: roles.text.code, boxShadow: `inset 0 0 0 1px ${roles.line.code}` }}>
            <Box component="pre" ref={sample} tabIndex={0} aria-label={caption ? `Code: ${caption}` : 'Code sample'} sx={{ ...syntaxSx, m: 0, p: 2.5, pr: 7, overflowX: 'auto', fontFamily: codeFontStack, fontSize: '0.9375rem', lineHeight: 1.6,
                '&:focus-visible': { outline: `2px solid ${roles.focus.onChrome}`, outlineOffset: 2 } }}><code>{highlighted}</code></Box>
            <Tooltip title={copied ? 'Copied' : 'Copy code'} onClose={dismissFeedback}>
                <ButtonBase aria-label={copied ? 'Code copied' : 'Copy code'} aria-busy={busy || undefined} onClick={() => void copy()}
                    onBlur={dismissFeedback} onMouseLeave={dismissFeedback} onKeyDown={event => { if (event.key === 'Escape') dismissFeedback(); }} sx={{ position: 'absolute', top: 8, right: 8, width: 40, height: 40, borderRadius: '50%', color: roles.text.onChrome, '&:hover': { bgcolor: roles.chrome.raised },
                        '&::after': { content: '""', position: 'absolute', inset: -2, borderRadius: 'inherit' },
                        '&.Mui-focusVisible': { outline: `2px solid ${roles.focus.onChrome}` } }}>
                    <PresentationIcon name={copied ? 'check' : 'copy'} sx={{ fontSize: 18 }} />
                </ButtonBase>
            </Tooltip>
            <Typography role="status" className={failed ? undefined : 'cm-visually-hidden'} variant="caption"
                sx={failed ? { display: 'block', px: 2.5, pb: 2, color: roles.text.code } : undefined}>{message}</Typography>
            {failed && <Box sx={{ px: 2.5, pb: 2 }}><ButtonBase onClick={selectCode} sx={{ minWidth: 44, minHeight: 44, px: 1.5,
                borderRadius: `${radius.pill}px`, typography: 'button', color: roles.text.code, bgcolor: roles.chrome.raised,
                '&.Mui-focusVisible': { outline: `2px solid ${roles.focus.onChrome}`, outlineOffset: 2 } }}>Select code</ButtonBase></Box>}
        </Box>
        {caption && <Typography component="figcaption" variant="caption" sx={{ display: 'block', mt: 1, color: 'text.secondary' }}>{caption}</Typography>}
    </Box>;
}

