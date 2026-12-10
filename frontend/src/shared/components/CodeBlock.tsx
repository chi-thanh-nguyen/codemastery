import { lazy, Suspense, useLayoutEffect, useRef, useState } from 'react';
import { Box, ButtonBase, Tooltip, Typography } from '@mui/material';
import { PresentationIcon } from './PresentationIcon';
import { codeFontStack, radius, roles } from '../../app/theme/theme';

/** Dark Modern's inherited syntax palette, adapted to highlight.js grammar scopes. */
export const syntaxSx = {
    '& .hljs-keyword, & .hljs-literal, & .hljs-tag': { color: roles.syntax.keyword },
    '& .hljs-string, & .hljs-regexp, & .hljs-template-tag': { color: roles.syntax.string },
    '& .hljs-comment, & .hljs-quote': { color: roles.syntax.comment },
    '& .hljs-number': { color: roles.syntax.number },
    '& .hljs-title, & .hljs-built_in': { color: roles.syntax.function },
    '& .hljs-type, & .hljs-title.class_, & .hljs-title.class_.inherited__': { color: roles.syntax.type },
    '& .hljs-variable, & .hljs-attr, & .hljs-attribute, & .hljs-property, & .hljs-params': { color: roles.syntax.variable },
    '& .hljs-meta, & .hljs-selector-tag, & .hljs-name': { color: roles.syntax.keyword },
    '& .hljs-subst, & .hljs-punctuation': { color: roles.text.code },
};

const SyntaxCode=lazy(()=>import('./codeHighlight').then(module=>({default:module.HighlightedCode}),()=>({default:({code}:{code:string})=>code})));
const syntaxLanguages=new Set(['bash','sh','shell','c','h','cpp','c++','cc','csharp','c#','cs','css','java','jsp','javascript','js','jsx','js-nolint','json','python','py','gyp','sql','typescript','ts','tsx','xml','html','xhtml','svg','rss','atom','xsd','xsl','plist','wsf']);
/** Code panel (DESIGN.md › Code and Markdown content). Syntax spans only; nothing is executed. */
export function CodeBlock({ code, caption, language }: { code: string; caption?: string; language?: string }) {
    const name=language?.trim().toLowerCase().split(/\s+/)[0];
    const eligible=!!name && syntaxLanguages.has(name) && code.length<=50_000;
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
                '&:focus-visible': { outline: `2px solid ${roles.focus.onChrome}`, outlineOffset: 2 } }}><code>{eligible ? <Suspense fallback={code}><SyntaxCode code={code} language={name}/></Suspense> : code}</code></Box>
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

