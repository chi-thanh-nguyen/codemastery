import { createLowlight } from 'lowlight';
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

// Only grammars used by current course content, plus JSON. No detection, dynamic assets or network.
const highlighter = createLowlight({ bash, c, cpp, csharp, css, java, javascript, json, python, sql, typescript, xml });
highlighter.registerAlias({ bash: ['sh', 'shell'], cpp: ['c++'], csharp: ['c#'], javascript: ['js-nolint'], typescript: ['tsx'] });

/** Grammar work stays off the UI thread; the owner may terminate any job. */
export function tokenizeCode(code: string, language: string) {
    if (code.length > 50_000 || !highlighter.registered(language)) return null;
    try { return highlighter.highlight(language, code).children; }
    catch { return null; }
}

// The document guard lets component tests exercise the same grammars with a Worker double.
if (typeof document === 'undefined' && typeof self !== 'undefined') {
    self.onmessage = (event: MessageEvent<{ id: number; code: string; language: string }>) => {
        const { id, code, language } = event.data;
        self.postMessage({ id, tree: tokenizeCode(code, language) });
    };
}
