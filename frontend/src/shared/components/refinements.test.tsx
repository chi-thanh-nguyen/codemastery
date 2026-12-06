// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { ThemeProvider } from '@mui/material';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appTheme, codePalette, themeRoles } from '../../app/theme/theme';
import { CodeBlock } from './CodeBlock';
import { GuidanceStack, type GuidanceEntryData } from './GuidanceStack';
import { PagedGuidanceGroup } from './PagedGuidanceGroup';
import { MarkdownRenderer } from './MarkdownRenderer';
import { PasswordField } from '../../features/auth/components/PasswordField';
import { LandingFooter, LandingRestoringView } from '../../features/catalogue/pages/LandingPage';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let host: HTMLDivElement, root: ReturnType<typeof createRoot>;
beforeEach(() => { host = document.createElement('div'); document.body.append(host); root = createRoot(host); });
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.restoreAllMocks(); });
const render = async (node: React.ReactNode) => act(async () => root.render(<MemoryRouter><ThemeProvider theme={appTheme} defaultMode="light" storageManager={null}>{node}</ThemeProvider></MemoryRouter>));
const button = (label: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
const click = async (node: HTMLElement) => act(async () => node.click());
const row = (id: string, group = 'Recommendations', tone: GuidanceEntryData['tone'] = 'lilac'): GuidanceEntryData => ({
    id, group, tone, icon: 'route', type: `Type ${id}`, meta: `Course ${id}`, body: <p>Reason {id}</p>, action: { label: `Open ${id}`, href: `/courses/${id}` },
});

describe('PR344 explicit guidance groups', () => {
    it('shows one family container with ordered, deliberate navigation and each original action', async () => {
        await render(<GuidanceStack entries={[row('a'), row('b'), row('c')]} />);
        expect(host.querySelectorAll('[data-guidance-surface]')).toHaveLength(1);
        expect(host.textContent).toContain('1 of 3'); expect(host.textContent).toContain('Reason a');
        expect(button('Previous entry').getAttribute('aria-disabled')).toBe('true');
        const next = button('Next entry'); next.focus(); await click(next);
        expect(document.activeElement).toBe(next); expect(host.textContent).toContain('2 of 3');
        expect(host.textContent).toContain('Course b'); expect(host.querySelector('a')?.getAttribute('href')).toBe('/courses/b');
        await click(next); await click(next);
        expect(host.textContent).toContain('3 of 3'); expect(host.textContent).toContain('Reason c');
        expect(button('Next entry').getAttribute('aria-disabled')).toBe('true');
        await click(button('Previous entry')); expect(host.textContent).toContain('Reason b');
    });
    it('never groups by color alone, moves entries across intervening families, or collapses warnings', async () => {
        await render(<GuidanceStack entries={[row('a'), row('b', 'Readiness'), row('c', 'Readiness', 'butter'), row('d'), { ...row('e'), group: undefined }]} />);
        expect(host.querySelectorAll('[data-guidance-surface]')).toHaveLength(5);
        expect(host.querySelector('nav')).toBeNull();
        expect([...host.querySelectorAll('a')].map(a => a.textContent)).toEqual(['Open a', 'Open b', 'Open c', 'Open d', 'Open e']);
    });
    it('keeps the selected identity across incoming rows and removes redundant singleton controls', async () => {
        await render(<GuidanceStack entries={[row('a'), row('b')]} />); await click(button('Next entry'));
        await render(<GuidanceStack entries={[row('a'), row('c'), row('b')]} />);
        expect(host.textContent).toContain('Reason b'); expect(host.textContent).toContain('3 of 3');
        vi.spyOn(document, 'hasFocus').mockReturnValue(true);
        button('Next entry').focus();
        await render(<GuidanceStack entries={[row('a')]} />);
        expect(host.querySelector('nav')).toBeNull(); expect(host.textContent).toContain('Reason a');
        expect(document.activeElement?.getAttribute('tabindex')).toBe('-1');
        await render(<GuidanceStack entries={[row('a'), row('b')]} />);
        expect(host.textContent).toContain('Reason a');
    });
    it('relinquishes focus recovery after an explicit blur', async () => {
        vi.spyOn(document, 'hasFocus').mockReturnValue(true);
        await render(<GuidanceStack entries={[row('a'), row('b')]} />);
        button('Next entry').focus(); button('Next entry').blur();
        await render(<GuidanceStack entries={[row('a')]} />);
        expect(document.activeElement).toBe(document.body);
    });
    it('does not steal focus from an outside control during an incoming shrink', async () => {
        const view = (entries: GuidanceEntryData[]) => <><button data-outside>Outside</button><GuidanceStack entries={entries} /></>;
        await render(view([row('a'), row('b')])); button('Next entry').focus();
        const outside = host.querySelector<HTMLButtonElement>('[data-outside]')!; outside.focus();
        await render(view([row('a')])); expect(document.activeElement).toBe(outside);
    });
    it('separates local entries from independent server page reads and resets on identity changes', async () => {
        const read = vi.fn(async (page: number) => ({ content: page === 0 ? ['a', 'b'] : ['c', 'd'], totalPages: 2 }));
        const entry = (id: string) => row(id, 'Results', 'mint');
        const view = (identity: string) => <PagedGuidanceGroup identity={identity} title="Results" read={read} entry={entry} />;
        await render(view('session-a'));
        await click(button('Next entry')); expect(host.textContent).toContain('Reason b'); expect(read).toHaveBeenCalledTimes(1);
        const serverNext = [...host.querySelectorAll('nav[aria-label="Results pages"] button')].find(b => b.textContent === 'Next')!;
        await click(serverNext as HTMLElement); expect(host.textContent).toContain('Reason c'); expect(read).toHaveBeenCalledTimes(2);
        await render(view('session-b')); expect(host.textContent).toContain('Reason a'); expect(read).toHaveBeenCalledTimes(3);
    });
});

describe('PR344 syntax and source fidelity', () => {
    it.each(['failure', 'unexpected node', 'source mismatch'])('falls back to intact text on highlighter %s', async kind => {
        vi.doMock('lowlight', () => ({ createLowlight: () => ({ registerAlias: () => undefined, registered: () => true,
            highlight: () => {
                if (kind === 'failure') throw new Error('Tokenizer failed');
                return { children: kind === 'source mismatch' ? [{ type: 'text', value: 'changed' }]
                    : [{ type: 'element', tagName: 'img', properties: { src: 'https://evil.test' }, children: [{ type: 'text', value: 'source' }] }] };
            } }) }));
        vi.resetModules();
        try { const { highlightCode } = await import('./codeHighlight'); expect(highlightCode('source', 'js')).toBe('source'); }
        finally { vi.doUnmock('lowlight'); vi.resetModules(); }
    });
    it.each([
        ['python', 'def greet(name):\n\treturn "Hello " + name\n'], ['js', 'const value = "return"; // const\n'],
        ['ts', 'interface User { name: string }\n'], ['sql', 'SELECT id FROM courses WHERE id = 1;'],
        ['java', 'public class Demo { int value = 1; }'], ['c', '#include <stdio.h>\nint main(void) { return 0; }'],
        ['c++', 'class Demo { public: int value = 1; };'], ['c#', 'public class Demo { string Name = "A"; }'],
        ['html', '<div title="test">Hello</div>'], ['css', '.lesson { color: red; }'], ['bash', 'echo "$PATH"'],
        ['json', '{"answer": 42}'], ['js-nolint', 'const answer = 42;'], ['tsx', 'const node = <p>Text</p>;'],
    ])('uses grammar tokens and preserves every source character: %s', async (language, code) => {
        await render(<CodeBlock language={language} code={code} />);
        expect(host.querySelector('pre code')?.textContent).toBe(code);
        expect(host.querySelector('pre code span[class]')).not.toBeNull();
    });
    it('distinguishes strings and comments from executable keywords', async () => {
        await render(<CodeBlock language="js" code={'const value = "return"; // const\n'} />);
        expect(host.querySelector('.hljs-keyword')?.textContent).toBe('const');
        expect(host.querySelector('.hljs-string')?.textContent).toBe('"return"');
        expect(host.querySelector('.hljs-comment')?.textContent).toBe('// const');
    });
    it.each([undefined, 'unknown', 'text'])('keeps unlabelled/unsupported code plain and inert: %s', async language => {
        const code = '<script>alert(1)</script>\n\t<img src="https://evil.test" onerror="evil()">';
        await render(<CodeBlock code={code} language={language} />);
        expect(host.querySelector('pre code')?.textContent).toBe(code);
        expect(host.querySelector('pre code span, script, img, iframe, [onerror]')).toBeNull();
    });
    it('keeps HTML grammar output inert and uses the fenced language through Markdown', async () => {
        const code = '<img src="https://evil.test" onerror="evil()">';
        await render(<MarkdownRenderer markdown={'```html\n' + code + '\n```'} />);
        expect(host.querySelector('.hljs-tag')).not.toBeNull(); expect(host.querySelector('pre code')?.textContent).toBe(code);
        expect(host.querySelector('img, [onerror]')).toBeNull();
    });
    it('falls back for large samples without truncation or loss of manual clipboard recovery', async () => {
        const code = 'const answer = 42;\n'.repeat(3000);
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: vi.fn().mockRejectedValue(new Error('denied')) } });
        await render(<CodeBlock language="js" code={code} />); await click(button('Copy code'));
        expect(host.querySelector('pre code')?.textContent).toBe(code); expect(host.querySelector('pre code span')).toBeNull();
        expect(navigator.clipboard.writeText).toHaveBeenCalledWith(code);
        expect(host.textContent).toContain("Couldn't copy the code.");
        await click([...host.querySelectorAll('button')].find(b => b.textContent === 'Select code')!);
        expect(window.getSelection()?.toString()).toBe(code);
    });
    it('keeps the Dark Modern code surface identical in both app schemes', () => {
        for (const values of Object.values(themeRoles)) {
            expect(values.bg.code).toBe(codePalette.background); expect(values.text.code).toBe(codePalette.foreground);
        }
    });
});

describe('PR344 password and public footer', () => {
    it('preserves the generated helper/error association when no custom description is supplied', async () => {
        await render(<PasswordField id="confirm" label="Confirm password" visible={false} onToggle={() => undefined} error helperText="Passwords must match." />);
        expect(host.querySelector('input')?.getAttribute('aria-describedby')).toBe('confirm-helper-text');
        expect(host.querySelector('#confirm-helper-text')?.textContent).toBe('Passwords must match.');
        expect(host.querySelector('input')?.getAttribute('aria-invalid')).toBe('true');
    });
    it.each(['current-password', 'new-password'])('retains native autocomplete, focus and validation semantics: %s', async autoComplete => {
        function Field() { const [visible, setVisible] = useState(false); return <PasswordField id="password" label="Password" name="password" required
            autoComplete={autoComplete} visible={visible} onToggle={() => setVisible(v => !v)} describedBy="password-help" helperText="Keep this private" />; }
        await render(<Field />);
        const input = host.querySelector('input')!; input.focus();
        expect(input.required).toBe(true); expect(input.autocomplete).toBe(autoComplete); expect(input.type).toBe('password');
        const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true }); button('Show password').dispatchEvent(event);
        expect(event.defaultPrevented).toBe(true); await click(button('Show password'));
        expect(input.type).toBe('text'); expect(input.getAttribute('aria-describedby')).toContain('password-help');
        expect(document.activeElement).toBe(input); expect(button('Hide password').getAttribute('aria-pressed')).toBe('true');
        button('Hide password').focus(); await click(button('Hide password')); expect(input.type).toBe('password');
        expect(document.activeElement).toBe(button('Show password'));
    });
    it('uses one footer landmark, real platform/project links and accurately scoped licensing', async () => {
        await render(<LandingFooter />);
        expect(host.querySelectorAll('footer')).toHaveLength(1);
        expect([...host.querySelectorAll('a')].map(a => a.getAttribute('href'))).toEqual(['/courses', '/login', '/register',
            'https://github.com/chi-thanh-nguyen/codemastery', 'https://github.com/chi-thanh-nguyen/codemastery/tree/main/docs',
            'https://github.com/chi-thanh-nguyen/codemastery/blob/main/LICENSE']);
        expect(host.textContent).toContain('Ho Chi Minh City University of Technology (HCMUT)');
        expect(host.textContent).toContain('2026 CodeMastery contributors'); expect(host.textContent).toContain('retain their own licenses');
        await render(<LandingRestoringView />); expect(host.querySelector('footer')).toBeNull();
    });
});
