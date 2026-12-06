import type { ReactNode } from 'react';
import { createLowlight } from 'lowlight';
import type { RootContent } from 'hast';
import bash from 'highlight.js/lib/languages/bash';
import c from 'highlight.js/lib/languages/c';
import cpp from 'highlight.js/lib/languages/cpp';
import csharp from 'highlight.js/lib/languages/csharp';
import css from 'highlight.js/lib/languages/css';
import java from 'highlight.js/lib/languages/java';
import javascript from 'highlight.js/lib/languages/javascript';
import json from 'highlight.js/lib/languages/json';
import python from 'highlight.js/lib/languages/python';
import sql from 'highlight.js/lib/languages/sql';
import typescript from 'highlight.js/lib/languages/typescript';
import xml from 'highlight.js/lib/languages/xml';
import { roles } from '../../app/theme/theme';

// Only grammars used by current course content, plus JSON. No detection, dynamic assets or network.
const highlighter = createLowlight({ bash, c, cpp, csharp, css, java, javascript, json, python, sql, typescript, xml });
highlighter.registerAlias({ bash: ['sh', 'shell'], cpp: ['c++'], csharp: ['c#'], javascript: ['js-nolint'], typescript: ['tsx'] });

/** AST-only output: accept text and span classes, never tags, attributes or HTML supplied by the source. */
export function highlightCode(code: string, language?: string): ReactNode {
    const name = language?.trim().toLowerCase().split(/\s+/)[0];
    // Large samples remain complete plain text rather than monopolizing the main thread with tokenization.
    if (!name || !highlighter.registered(name) || code.length > 50_000) return code;
    try {
        const tree = highlighter.highlight(name, code);
        const text = (node: RootContent): string => node.type === 'text' ? node.value : node.type === 'element' ? node.children.map(text).join('') : '';
        if (tree.children.map(text).join('') !== code) return code;
        const render = (node: RootContent, index: number): ReactNode => {
            if (node.type === 'text') return node.value;
            if (node.type !== 'element' || node.tagName !== 'span') throw new Error('Unexpected syntax node');
            const names = node.properties.className;
            const className = Array.isArray(names) ? names.filter((value): value is string => typeof value === 'string' && /^[\w-]+$/.test(value)).join(' ') : undefined;
            return <span key={index} className={className}>{node.children.map(render)}</span>;
        };
        return tree.children.map(render);
    } catch { return code; }
}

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
