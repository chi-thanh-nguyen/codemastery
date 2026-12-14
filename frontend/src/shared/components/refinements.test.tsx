// @vitest-environment jsdom
import { act, isValidElement, useState } from 'react';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import type { RootContent } from 'hast';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router';
import { ThemeProvider } from '@mui/material';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { appTheme, codePalette, presentationTokens, radius, roles, themeRoles } from '../../app/theme/theme';
import { CodeBlock } from './CodeBlock';
import { GuidanceStack, GuidanceViewport, type GuidanceEntryData } from './GuidanceStack';
import { PagedGuidanceGroup } from './PagedGuidanceGroup';
import { ApiError } from '../types/apiTypes';
import { MarkdownRenderer } from './MarkdownRenderer';
import { PasswordField } from '../../features/auth/components/PasswordField';
import { LandingFooter, LandingRestoringView } from '../../features/catalogue/pages/LandingPage';
import { LandingPage } from '../../features/catalogue/pages/LandingPage';
import { COURSE_LOGOS, CourseMark, courseLanguage } from './CourseMark';
import { PathSpine, type SpineNode } from './PathSpine';
import { NotificationItem, notificationPresentation } from '../../features/interaction/components/NotificationItem';
import { tokenizeCode } from './codeHighlight.worker';
import { renderCode } from './codeHighlight';
import { LessonContent, LiveLessonContent } from '../../features/learning/components/LessonContent';
import { PlacementPrompt } from '../../features/mastery/components/PlacementPrompt';
import { SkillDetailPanel } from '../../features/mastery/components/SkillDetailPanel';
import type { SkillView } from '../../features/mastery/types/masteryTypes';
import { PasswordChecklist } from '../../features/auth/components/RegisterForm';
import { QuizTimer } from '../../features/assessment/components/QuizTimer';
import { ContractNote } from '../../app/preview/previewKit';
import { FileUploadField } from './FileUploadField';
import { masteryMeta } from './StatusPill';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
/** Exercise the real grammar/AST path; real worker scheduling and responsiveness are browser-checked. */
class GrammarWorker {
    onmessage: ((event: MessageEvent) => void) | null = null;
    onerror: ((event: Event) => void) | null = null;
    onmessageerror: ((event: Event) => void) | null = null;
    terminated = false;
    postMessage({ id, code, language }: { id: number; code: string; language: string }) {
        queueMicrotask(() => {
            if (!this.terminated) this.onmessage?.(new MessageEvent('message', { data: { id, tree: tokenizeCode(code, language) } }));
        });
    }
    terminate() { this.terminated = true; }
}
let host: HTMLDivElement, root: ReturnType<typeof createRoot>;
beforeEach(() => { vi.stubGlobal('Worker', GrammarWorker); host = document.createElement('div'); document.body.append(host); root = createRoot(host); });
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });
const render = async (node: React.ReactNode) => act(async () => { root.render(<MemoryRouter><ThemeProvider theme={appTheme} defaultMode="light" storageManager={null}>{node}</ThemeProvider></MemoryRouter>); await import('./codeHighlight'); });
const button = (label: string) => host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;
const click = async (node: HTMLElement) => act(async () => node.click());
const row = (id: string, group = 'Recommendations', tone: GuidanceEntryData['tone'] = 'lilac'): GuidanceEntryData => ({
    id, group, tone, icon: 'route', type: `Type ${id}`, meta: `Course ${id}`, body: <p>Reason {id}</p>, action: { label: `Open ${id}`, href: `/courses/${id}` },
});

describe('PR359 Selected skill composition', () => {
    const rootSkill: SkillView = { id: 'root', name: 'Variables', state: 'mastered', prerequisiteIds: [], relatedLessons: [] };
    const selected: SkillView = { id: 'selected', name: 'Reasoning about loops', description: 'Trace each iteration.', state: 'weak',
        prerequisiteIds: ['root'], latestScore: 0, latestAssessedAtLabel: 'Dec 3, 2026', relatedLessons: [
            { id: 'done', title: 'Tracing values', progress: 'Completed' },
            { id: 'next', title: 'Choosing a loop', progress: 'Not started' },
            { id: 'skip', title: 'Advanced loop patterns', progress: 'Mastered' },
        ] };
    const dependent: SkillView = { id: 'dependent', name: 'Functions', state: 'unknown', prerequisiteIds: ['selected'], relatedLessons: [] };
    const skillsById = new Map([rootSkill, selected, dependent].map(skill => [skill.id, skill]));
    const props = { skill: selected, skillsById, onSelectSkill: vi.fn() };
    it('uses the skill heading once and preserves description, meaning, zero score, time and Updated', async () => {
        await render(<SkillDetailPanel {...props} updated />);
        const panel = host.querySelector('section')!;
        expect(panel.querySelector('h2')?.textContent).toBe(selected.name);
        expect(panel.getAttribute('aria-labelledby')).toBe(panel.querySelector('h2')?.id);
        expect(panel.textContent?.startsWith('Selected skill')).toBe(false);
        expect(panel.textContent).toContain('Trace each iteration.');
        expect(panel.textContent).toContain(masteryMeta.weak.meaning);
        expect(panel.textContent).toContain('Latest score0% · Dec 3, 2026');
        expect(panel.textContent).toContain('Updated');
    });
    it('consolidates both relationship directions without removing named skill navigation', async () => {
        const onSelectSkill = vi.fn();
        await render(<SkillDetailPanel {...props} onSelectSkill={onSelectSkill} />);
        const details = host.querySelector('details')!;
        expect(details.open).toBe(false); expect(details.querySelector('summary')?.textContent).toBe('Skill connections');
        details.open = true;
        expect(details.textContent).toContain('Prerequisites'); expect(details.textContent).toContain('Builds toward');
        for (const [name, id] of [['Variables, Mastered. Select skill', 'root'], ['Functions, Unknown. Select skill', 'dependent']]) {
            await click(details.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!);
            expect(onSelectSkill).toHaveBeenLastCalledWith(id);
        }
        await render(<SkillDetailPanel {...props} skill={rootSkill} />);
        expect(host.querySelector('details')).toBe(details); expect(details.open).toBe(true);
        expect(host.querySelector('details')?.textContent).toContain('None — this skill starts a path.');
        expect(host.textContent).toContain('No quiz result yet');
    });
    it('keeps each lesson title and its own status tags within one native destination', async () => {
        const onOpenLesson = vi.fn(), Where = () => <output>{useLocation().pathname}</output>;
        await render(<><SkillDetailPanel {...props} recommendedLessonId="NEXT" lessonHref={id => `/lessons/${id}`} onOpenLesson={onOpenLesson} /><Where /></>);
        const groups = host.querySelectorAll('ul[aria-label="Related lessons"] > li');
        expect(groups).toHaveLength(3);
        for (const [index, expected] of ['Completed', 'RecommendedNot started', 'Mastered · Counted as complete'].entries()) {
            const link = groups[index].querySelector<HTMLAnchorElement>('a')!;
            expect(link.getAttribute('href')).toBe(`/lessons/${selected.relatedLessons[index].id}`);
            expect(link.querySelector('[data-lesson-title]')?.textContent).toBe(selected.relatedLessons[index].title);
            expect(link.querySelector('[data-lesson-status]')?.textContent).toBe(expected);
        }
        const target = groups[1].querySelector<HTMLAnchorElement>('a')!, modified = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
        await act(async () => target.dispatchEvent(modified)); expect(modified.defaultPrevented).toBe(false);
        expect(host.querySelector('output')?.textContent).toBe('/');
        await click(target); expect(host.querySelector('output')?.textContent).toBe('/lessons/next');
        expect(onOpenLesson).not.toHaveBeenCalled();
    });
    it('retains callback-only lesson actions and read-only empty states', async () => {
        const onOpenLesson = vi.fn();
        await render(<SkillDetailPanel {...props} onOpenLesson={onOpenLesson} />);
        const action = host.querySelector<HTMLButtonElement>('ul[aria-label="Related lessons"] button')!;
        expect(action.textContent).toContain('Tracing valuesCompleted'); await click(action);
        expect(onOpenLesson).toHaveBeenCalledWith('done');
        await render(<SkillDetailPanel {...props} skill={dependent} />);
        expect(host.textContent).toContain('No published lessons are mapped to this skill yet.');
        await render(<SkillDetailPanel {...props} skill={null} />);
        expect(host.querySelector('h2')?.textContent).toBe('Selected skill');
        expect(host.textContent).toContain('Select a skill to see related lessons and your latest score.');
    });
});

describe('PR359 purpose-based icon foregrounds', () => {
    it('pairs placement and upload feedback glyphs with primary content without recolouring their controls', async () => {
        await render(<><PlacementPrompt onStart={() => {}} onSkip={() => {}} />
            <FileUploadField label="Accepted file" state={{ kind: 'accepted', fileName: 'accepted.pdf', detail: 'Uploaded just now.' }} onSelect={() => {}} />
            <FileUploadField label="Rejected file" state={{ kind: 'rejected', message: 'Choose a PDF file.' }} onSelect={() => {}} /></>);
        const placement = host.querySelector('section[aria-labelledby="placement-title"]')!;
        const feedback = [...host.querySelectorAll('[role="status"] > div')];
        expect(feedback).toHaveLength(2);
        for (const block of [placement, ...feedback]) expect(getComputedStyle(block.querySelector('svg')!).color).toBe(getComputedStyle(block.querySelector('h2, p')!).color);
        expect(placement.querySelector('h2')!.textContent).toBe('Take a short placement diagnostic');
        expect(host.querySelector('[id$="-error"]')!.textContent).toBe('Choose a PDF file.');
        const choose = [...host.querySelectorAll('button')].filter(node => node.textContent === 'Choose a file');
        expect(choose).toHaveLength(2);
        expect(choose.every(node => !node.disabled)).toBe(true);
    });
    it('uses content and supporting-note roles for preview information rather than an action accent', async () => {
        await render(<><LessonContent blocks={[{ kind: 'note', text: 'Trace the loop boundaries.' }]} />
            <ContractNote>Sample interaction; nothing is uploaded.</ContractNote></>);
        expect(getComputedStyle(host.querySelector('svg')!).color).toBe(getComputedStyle(host.querySelector('p')!).color);
        expect(getComputedStyle(host.querySelector('[role="note"] svg')!).color).toBe(roles.text.strongSecondary);
    });
    it.each([300, 50, 20])('preserves the direct countdown state accent at %s seconds', async seconds => {
        await render(<QuizTimer remainingSeconds={seconds} totalSeconds={300} />);
        const expected = seconds === 20 ? roles.tone.rose.strong : seconds === 50 ? roles.tone.butter.strong : roles.text.primary;
        expect(getComputedStyle(host.querySelector('svg')!).color).toBe(expected);
        expect(host.querySelector('[role="timer"]')!.getAttribute('aria-label')).toContain('Time left');
    });
    it('preserves explicit password state glyphs, inherited validation foregrounds and accessible outcomes', async () => {
        await render(<PasswordChecklist password="a" id="icon-password-rules" />);
        const checks = [...host.querySelectorAll('li')];
        expect(checks).toHaveLength(2);
        expect(checks[0].textContent).toContain('not met yet'); expect(checks[1].textContent).toContain(', met');
        expect(getComputedStyle(checks[1]).color).toBe(roles.tone.mint.strong);
        expect(checks.every(node => getComputedStyle(node.querySelector('svg')!).color === getComputedStyle(node).color)).toBe(true);
    });
});

describe('PR359 browser selection boundaries', () => {
    const browserScenarios = createRequire(import.meta.url)('./refinements.browser.cjs');
    it('rejects an all-empty supplied filter before launching a browser', async () => {
        const launch = vi.fn();
        await expect(browserScenarios({ playwright: { chromium: { launch } }, engine: 'chromium', caseFilter: ' |  |' })).rejects.toThrow('non-empty term');
        expect(launch).not.toHaveBeenCalled();
    });
    it('does not run unrelated cases when a missing name has a trailing separator', async () => {
        const close = vi.fn(), newContext = vi.fn();
        const result = await browserScenarios({ playwright: { chromium: { launch: async () => ({ close, newContext }) } },
            engine: 'chromium', out: '/tmp/pr359-case-filter', caseFilter: 'No such case|' });
        expect(newContext).not.toHaveBeenCalled(); expect(result.passed).toEqual([]); expect(result.failed).toEqual([]); expect(close).toHaveBeenCalledOnce();
    });
    it('still selects a valid alternative after an unmatched filter term', async () => {
        const close = vi.fn(), newContext = vi.fn().mockRejectedValue(new Error('selected scenario'));
        await expect(browserScenarios({ playwright: { chromium: { launch: async () => ({ close, newContext }) } },
            engine: 'chromium', out: '/tmp/pr359-case-filter', caseFilter: 'No such case|PR359 supplementary Theme light' })).rejects.toThrow('selected scenario');
        expect(newContext).toHaveBeenCalledOnce(); expect(close).toHaveBeenCalledOnce();
    });
});

describe('PR359 supplementary consistency', () => {
    it.each([
        'C Pointers and Memory Management', 'C Arrays and Strings', 'C Functions', 'C Data Structures',
        'C: Pointers', 'C - Memory Management', 'Pointers in C', 'Memory Management in C',
        'Data Structures and Algorithms with C', 'ANSI C', 'ISO C', 'C89', 'C90 Basics',
        'C95', 'C99 Functions', 'C11 Atomics', 'C17', 'C18', 'C23', 'C / C11',
    ])('uses the same C artwork for the identifiable course %s', title => {
        expect(courseLanguage({ title })).toBe('c');
    });
    it.each(['C Pointers and Go', 'C Pointers and Memory Management and Go', 'C11 and Python', 'C / C++', 'Objective-C Pointers', 'Chapter C', 'Grade C', 'C Grade', 'CMake', 'ABC'])
        ('keeps mixed or non-C contexts conservative for %s', title => {
            expect(courseLanguage({ title })).toBeNull();
        });
    it('maps C topic descriptions and rendered course titles through the unchanged registry and container', async () => {
        expect(courseLanguage({ title: 'Systems foundations', description: 'Pointers and memory management in C.' })).toBe('c');
        const titles = ['C Programming', 'C Pointers and Memory Management', 'C11 Atomics'];
        await render(<>{[32, 48].flatMap(size => titles.map(title => <CourseMark key={size + title} title={title} size={size} />))}</>);
        const marks = [...host.querySelectorAll('[data-course-mark]')];
        expect(marks).toHaveLength(6);
        for (const mark of marks) {
            expect(mark.getAttribute('data-course-mark')).toBe('c');
            expect(mark.querySelector('img')?.getAttribute('src')).toBe(COURSE_LOGOS.c.src);
            expect(getComputedStyle(mark).backgroundColor).toBe(roles.bg.courseMark);
        }
        expect(COURSE_LOGOS.c.scale).toBe(COURSE_LOGOS.cpp.scale);
    });
    it.each([
        ['Python on the go', 'python'], ['TypeScript on the GO', 'typescript'],
        ['C Programming on the go', 'c'], ['C++ on the go', 'cpp'],
        ['Go beyond Python', 'python'], ['Go further with TypeScript', 'typescript'],
        ['Python: ready, set, go', 'python'], ['Go-to Python recipes', 'python'], ['Go-based Python exercises', 'python'],
        ['Learn Python and go deeper', 'python'], ['Python and go home', 'python'],
        ['Python and Go', null], ['python and go', null], ['Go & Python', null],
        ['Python, Go: concurrency', null], ['C++/Go', null], ['Go/C++', null],
        ['Python to Go', null], ['Go versus Python', null], ['C, Go and Python', null],
        ['Python and Go fundamentals', null], ['Go for Python developers', null],
        ['Go Web Development', null], ['Python and Go Web Development', null],
        ['Go HTTP APIs', null], ['TypeScript and Go HTTP APIs', null],
        ['Python and go deeper into loops', 'python'],
        ['Python APIs with Go', null], ['Python examples in Go', null],
        ['Go Basics with Python examples', null], ['Python and Golang', null],
        ['PYTHON / GOLANG', null], ['TypeScript and golang', null],
    ] as const)('uses Go language evidence in %s (%s)', (title, expected) => {
        expect(courseLanguage({ title })).toBe(expected);
    });
    it.each(['Go', 'go', 'Go: concurrency', 'Go – concurrency', 'Go - concurrency', 'Go Fundamentals', 'go programming', 'Programming in Go', 'Learn Go', 'Go for beginners', 'Building APIs with Go', 'Go Web Development', 'Go HTTP APIs', 'Golang', 'GOLANG'])
        ('keeps the unsupported Go language title %s authoritative over its description', title => {
            expect(courseLanguage({ title, description: 'Python examples.' })).toBeNull();
        });
    it.each([
        ['On the go', 'Practice Python anywhere.', 'python'],
        ['Go further', 'Learn TypeScript.', 'typescript'],
        ['Programming', 'Study Python on the go.', 'python'],
        ['Programming', 'Compare Python and Go.', null],
        ['Programming', 'Python and go deeper into loops.', 'python'],
        ['Python on the go', 'Comparison with Go programming.', 'python'],
    ] as const)('keeps Go evidence and title precedence consistent for %s / %s', (title, description, expected) => {
        expect(courseLanguage({ title, description })).toBe(expected);
    });
    it('renders supported prose titles and genuine Go ambiguity through the same Course Mark owner', async () => {
        await render(<><CourseMark title="Python on the go" /><CourseMark title="Python and Go" /><CourseMark title="Go" description="Python examples." /></>);
        expect([...host.querySelectorAll('[data-course-mark]')].map(node => node.getAttribute('data-course-mark'))).toEqual(['python', 'generic', 'generic']);
    });
    it('scans complete repeated metadata without guessing from an earlier supported name', () => {
        const prose = 'Python and go deeper into loops. '.repeat(4000);
        expect(courseLanguage({ title: prose })).toBe('python');
        expect(courseLanguage({ title: prose + 'Go Web Development', description: 'Python examples.' })).toBeNull();
        expect(courseLanguage({ title: 'Programming', description: prose + 'Go HTTP APIs' })).toBeNull();
        const cTopics = 'Chapter C, ' + 'memory management '.repeat(4000);
        expect(courseLanguage({ title: cTopics, description: 'Python examples.' })).toBeNull();
        expect(courseLanguage({ title: cTopics + 'in C.' })).toBe('c');
    });
    it.each(['C++17 Fundamentals', 'C+++'])('does not replace conservative title evidence with description artwork for %s', title => {
        expect(courseLanguage({ title, description: 'Python examples.' })).toBeNull();
    });
    it.each([
        ['C', 'c'], ['C Programming', 'c'], ['Programming in C.', 'c'], ['Learn C', 'c'],
        ['C++ Fundamentals', 'cpp'], ['Learn C++: templates', 'cpp'], ['(C++)', 'cpp'],
        ['C / C++', null], ['C and Python', null], ['C++ and TypeScript', null],
        ['C Programming and Go', null], ['C++ and Go', null], ['Python and Go', null],
        ['C# Fundamentals', 'csharp'], ['C Sharp programming', 'csharp'], ['CSharp Basics', 'csharp'],
        ['Java versus JavaScript', null], ['Python and JavaScript', null], ['Java Basics', 'java'],
        ['CSS', null], ['CMake', null], ['ABC', null], ['Chapter C', null], ['Grade C', null],
        ['Objective-C', null], ['Objective-C++', null], ['C+++', null], ['C++17', null],
    ] as const)('conservatively resolves %s to %s', (title, expected) => expect(courseLanguage({ title })).toBe(expected));
    it('keeps title precedence and refuses multi-language descriptions without guessing', () => {
        expect(courseLanguage({ title: 'C++ Basics', description: 'Comparison with Python.' })).toBe('cpp');
        expect(courseLanguage({ title: 'Programming', description: 'Learn C programming.' })).toBe('c');
        expect(courseLanguage({ title: 'Programming', description: 'C and C++ programming.' })).toBeNull();
        expect(courseLanguage({ title: 'C# Basics', description: 'Python examples.' })).toBe('csharp');
    });
    it('uses one fallback drawing and unchanged neutral containers at both sizes', async () => {
        await render(<>{[32,48].flatMap(size => ['C Programming','C++ Basics','C# Basics','Pointers','Memory'].map(title => <CourseMark key={String(size) + title} title={title} size={size} />))}</>);
        const generic = [...host.querySelectorAll('[data-course-mark="generic"]')];
        expect(new Set(generic.map(mark => mark.querySelector('svg')?.innerHTML)).size).toBe(1);
        const glyph = generic[0].querySelector('svg')!;
        expect(glyph.getAttribute('viewBox')).toBe('0 0 24 24');
        expect([...glyph.querySelectorAll('path')].map(path => path.getAttribute('d'))).toEqual([
            'm7.5 4.5-6 7.5 6 7.5m9-15 6 7.5-6 7.5', 'm12 8 4 4-4 4-4-4Z',
        ]);
        expect(glyph.querySelector('path[fill="currentColor"][stroke="none"]')).not.toBeNull();
        for (const mark of host.querySelectorAll('[data-course-mark]')) {
            expect(getComputedStyle(mark).backgroundColor).toBe(roles.bg.courseMark);
            expect(mark.getAttribute('aria-hidden')).toBe('true');
        }
        for (const mark of generic) expect(getComputedStyle(mark).color).toBe(roles.brand.courseMark);
        expect(new Set(Object.keys(COURSE_LOGOS))).toEqual(new Set(['python', 'typescript', 'c', 'cpp', 'csharp', 'java', 'javascript', 'sql']));
    });
    it.each([false,true])('discloses read state programmatically and draws only the unread glyph (read=%s)', async read => {
        const mark=vi.fn();
        await render(<NotificationItem notification={{id:'n',type:'CONTENT',message:'A complete message.',read,createdAtLabel:'10:00',dayGroup:'Today'}} onMarkRead={mark} href="/courses/a" />);
        expect(host.querySelectorAll('[data-notification-unread]')).toHaveLength(read?0:1);
        expect(host.querySelector('h3 .cm-visually-hidden')?.textContent).toBe(read?', Read':', Unread');
        expect(host.querySelector('[data-notification-link]')?.textContent).toBe('Open notification');
        expect(mark).not.toHaveBeenCalled();
    });
    const luminance=(hex:string) => {
        const c=hex.slice(1).match(/../g)!.map(value => Number.parseInt(value,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
        return .2126*c[0]+.7152*c[1]+.0722*c[2];
    };
    const contrast=(a:string,b:string) => (Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05);
    it.each(['light','dark'] as const)('retains readable semantic foregrounds across the %s scheme', scheme => {
        const r=themeRoles[scheme];
        for (const ground of [r.bg.canvas,r.bg.surface,r.bg.fill,r.bg.raised,r.bg.hover]) {
            expect(contrast(r.text.primary,ground)).toBeGreaterThanOrEqual(4.5);
            expect(contrast(r.text.secondary,ground)).toBeGreaterThanOrEqual(4.5);
        }
        for (const family of Object.values(r.tone)) for (const ground of [family.tint,family.soft]) {
            expect(contrast(r.text.primary,ground)).toBeGreaterThanOrEqual(4.5);
            expect(contrast(r.text.strongSecondary,ground)).toBeGreaterThanOrEqual(4.5);
            expect(contrast(r.accent.linkOnTint,ground)).toBeGreaterThanOrEqual(4.5);
        }
        expect(contrast(r.accent.linkOnTint,r.bg.fill)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(r.accent.linkOnTint,r.bg.selected)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(r.text.onChromeMuted,r.bg.frame)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(r.text.onChrome,r.bg.frame)).toBeGreaterThanOrEqual(4.5);
        expect(contrast(r.text.inverse,r.bg.inverse)).toBeGreaterThanOrEqual(4.5);
    });
});

describe('PR344 explicit guidance groups', () => {
    it('uses source order rather than group size to break unfocused merge ties', async () => {
        const separator = row('separator', 'Deadlines', 'butter');
        await render(<GuidanceStack entries={[row('a'), row('b'), separator, row('c'), row('d'), row('e')]} />);
        const controls = host.querySelectorAll<HTMLButtonElement>('button[aria-label="Next entry"]');
        await click(controls[0]); await click(controls[1]); await click(controls[1]);
        await render(<GuidanceStack entries={[row('a'), row('b'), row('c'), row('d'), row('e')]} />);
        expect(host.querySelector('[data-guidance-body]')?.textContent).toBe('Reason b');
    });
    it('recovers to content when a removed selected entry would reuse its focused action', async () => {
        vi.spyOn(document, 'hasFocus').mockReturnValue(true);
        await render(<GuidanceStack entries={[row('a'), row('b'), row('c')]} />);
        await click(button('Next entry'));
        const action = host.querySelector<HTMLAnchorElement>('a')!; action.focus();
        await render(<GuidanceStack entries={[row('a'), row('c')]} />);
        expect(action.isConnected).toBe(false);
        expect(document.activeElement).toBe(host.querySelector('[data-guidance-content]'));
        expect(host.querySelector('a')?.getAttribute('href')).toBe('/courses/a');
    });
    it('uses the incoming source order for a reordered merge and retains outside focus', async () => {
        const view = (entries: GuidanceEntryData[]) => <><button data-outside>Outside</button><GuidanceStack entries={entries} /></>;
        await render(view([row('a'), row('b'), row('separator', 'Deadlines', 'butter'), row('c'), row('d')]));
        for (const next of host.querySelectorAll<HTMLButtonElement>('button[aria-label="Next entry"]')) await click(next);
        const outside = host.querySelector<HTMLButtonElement>('[data-outside]')!; outside.focus();
        await render(view([row('c'), row('d'), row('a'), row('b')]));
        expect(host.querySelector('[data-guidance-body]')?.textContent).toBe('Reason d');
        expect(document.activeElement).toBe(outside);
    });
    it('keeps a later same-family group selected when an earlier group is removed', async () => {
        const separator = row('separator', 'Deadlines', 'butter');
        await render(<GuidanceStack entries={[row('a'), row('b'), separator, row('c'), row('d')]} />);
        await click(host.querySelectorAll<HTMLButtonElement>('button[aria-label="Next entry"]')[1]);
        const next = host.querySelectorAll<HTMLButtonElement>('button[aria-label="Next entry"]')[1]; next.focus();
        await render(<GuidanceStack entries={[row('c'), row('d')]} />);
        expect(host.textContent).toContain('Reason d');
        expect(document.activeElement).toBe(next);
    });
    it('moves a split group identity with its surviving selected entry', async () => {
        await render(<GuidanceStack entries={[row('a'), row('b'), row('c'), row('d')]} />);
        await click(button('Next entry')); await click(button('Next entry')); await click(button('Next entry'));
        const next = button('Next entry'); next.focus();
        await render(<GuidanceStack entries={[row('a'), row('b'), row('separator', 'Deadlines', 'butter'), row('c'), row('d')]} />);
        expect([...host.querySelectorAll('[data-guidance-body]')].map(el => el.textContent)).toEqual(['Reason a', 'Reason separator', 'Reason d']);
        expect(document.activeElement).toBe(next);
        expect(next.closest('li')?.textContent).toContain('Reason d');
    });
    it('retains the focused selection when two same-family groups merge', async () => {
        await render(<GuidanceStack entries={[row('a'), row('b'), row('separator', 'Deadlines', 'butter'), row('c'), row('d')]} />);
        const next = host.querySelectorAll<HTMLButtonElement>('button[aria-label="Next entry"]')[1];
        await click(next); next.focus();
        await render(<GuidanceStack entries={[row('a'), row('b'), row('c'), row('d')]} />);
        expect(host.textContent).toContain('Reason d'); expect(document.activeElement).toBe(next);
    });
    it('retains both selected identities when disjoint same-family groups exchange positions', async () => {
        const separator = row('separator', 'Deadlines', 'butter');
        await render(<GuidanceStack entries={[row('a'), row('b'), separator, row('c'), row('d')]} />);
        for (const next of host.querySelectorAll<HTMLButtonElement>('button[aria-label="Next entry"]')) await click(next);
        await render(<GuidanceStack entries={[row('c'), row('d'), separator, row('a'), row('b')]} />);
        expect([...host.querySelectorAll('[data-guidance-body]')].map(el => el.textContent)).toEqual(['Reason d', 'Reason separator', 'Reason b']);
    });
    it('recovers an owned action removed by incoming data, including an entire group', async () => {
        vi.spyOn(document, 'hasFocus').mockReturnValue(true);
        await render(<GuidanceStack entries={[row('a'), row('b')]} />);
        host.querySelector<HTMLAnchorElement>('a')!.focus();
        await render(<GuidanceStack entries={[{ ...row('a'), action: undefined }, row('b')]} />);
        expect(document.activeElement?.getAttribute('tabindex')).toBe('-1');
        await render(<GuidanceStack entries={[row('a')]} />); host.querySelector<HTMLAnchorElement>('a')!.focus();
        await render(<GuidanceStack entries={[]} />);
        expect(document.activeElement).not.toBe(document.body);
        expect(document.activeElement?.textContent).toContain('Nothing else needs your attention.');
    });
    it('retains surviving selection and focus when the first entry disappears', async () => {
        await render(<GuidanceStack entries={[row('a'), row('b'), row('c')]} />);
        await click(button('Next entry')); await click(button('Next entry'));
        const next=button('Next entry'); next.focus();
        await render(<GuidanceStack entries={[row('b'), row('c')]} />);
        expect(host.textContent).toContain('Reason c'); expect(host.textContent).toContain('2 of 2'); expect(document.activeElement).toBe(next);
        vi.spyOn(document,'hasFocus').mockReturnValue(true);
        await render(<GuidanceStack entries={[row('c')]} />);
        expect(document.activeElement?.getAttribute('tabindex')).toBe('-1'); expect(host.textContent).toContain('Reason c');
    });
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
    it('keeps event time in the header, prioritizes the unchanged resource title and omits only duplicate context', async () => {
        const time='2026-12-09T08:00:00Z';
        await render(<GuidanceStack entries={[{...row('a'),title:'Exact resource title',context:'Course context',meta:'Due Dec 9, 8:00 AM',dateTime:time}]} />);
        const card=host.querySelector('[data-guidance-entry]')!;
        expect(card.querySelector('[data-guidance-header] time')?.getAttribute('datetime')).toBe(time);
        expect(card.querySelector('[data-guidance-body] time')).toBeNull();
        expect(card.querySelector('[data-guidance-title]')?.textContent).toBe('Exact resource title');
        expect(card.querySelector('[data-guidance-body]')?.textContent).toContain('Course context');
        await render(<GuidanceStack entries={[{...row('a'),title:'Exact resource title',context:'Exact resource title'}]} />);
        expect(host.querySelector('[data-guidance-body]')?.textContent?.match(/Exact resource title/g)).toHaveLength(1);
        expect(host.querySelector('time')).toBeNull();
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
    it('uses one footer with bounded prefetch and cache-hit revalidation', async () => {
        const read = vi.fn(async (page: number) => ({ content: page === 0 ? ['a', 'b'] : ['c', 'd'], page, size: 2, totalElements: 4, totalPages: 2 }));
        const entry = (id: string) => row(id, 'Results', 'mint');
        const view = (identity: string) => <PagedGuidanceGroup identity={identity} title="Results" read={read} entry={entry} allRowsEligible />;
        await render(view('session-a'));
        const nav = host.querySelector('nav[aria-label="Results entries"]')!;
        expect(host.querySelectorAll('nav')).toHaveLength(1);
        expect(nav.querySelector('[role="status"]')?.textContent).toBe('1 of 4');
        expect(nav.querySelectorAll('button')).toHaveLength(2);
        expect([...nav.querySelectorAll('button')].every(node => !node.textContent)).toBe(true);
        expect(host.querySelector('[data-guidance-surface]')!.compareDocumentPosition(nav) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        await click(button('Next entry')); expect(host.textContent).toContain('Reason b'); expect(read).toHaveBeenCalledTimes(2);
        await click(button('Next entry')); expect(host.textContent).toContain('Reason c'); expect(read).toHaveBeenCalledTimes(3);
        expect(nav.querySelector('[role="status"]')?.textContent).toBe('3 of 4');
        await click(button('Previous entry')); expect(host.textContent).toContain('Reason b'); expect(read).toHaveBeenCalledTimes(4);
        await click(button('Previous entry')); expect(host.textContent).toContain('Reason a'); expect(read).toHaveBeenCalledTimes(4);
        expect(host.querySelector('nav')).toBe(nav);
        await render(view('session-b')); expect(host.textContent).toContain('Reason a'); expect(read).toHaveBeenCalledTimes(6);
    });
});

describe('PR344 F-J presentation invariants',()=>{
    it.each(['done','current','recommended','todo','static'] as SpineNode[])('colors both halves of each edge from its starting node (%s)',async first=>{
        const nodes:SpineNode[]=[first,'done','todo','done'];
        await render(<PathSpine sections={[{id:'chapter',items:nodes.map((node,i)=>({id:String(i),node,content:<p>Lesson {i}</p>}))},{id:'single',items:[{id:'only',node:'done',content:'Single lesson'}]}]}/>);
        const items=[...host.querySelectorAll('ol')][0].querySelectorAll('li');
        expect(items[0].querySelector('[data-path-segment="incoming"]')).toBeNull(); expect(items[3].querySelector('[data-path-segment="outgoing"]')).toBeNull();
        for(let i=0;i<nodes.length-1;i++){
            const outgoing=items[i].querySelector<HTMLElement>('[data-path-segment="outgoing"]')!,incoming=items[i+1].querySelector<HTMLElement>('[data-path-segment="incoming"]')!;
            expect(outgoing.dataset.pathLine).toBe(nodes[i]==='done'?'solid':'dashed');expect(incoming.dataset.pathLine).toBe(outgoing.dataset.pathLine);
            expect(getComputedStyle(incoming).backgroundImage).toBe(getComputedStyle(outgoing).backgroundImage);
            expect(getComputedStyle(incoming).backgroundColor).toBe(getComputedStyle(outgoing).backgroundColor);
        }
        expect([...host.querySelectorAll('ol')][1].querySelector('[data-path-line]')).toBeNull();
    });
    it('uses the shared illustrative Path Spine without claiming learner progress',async()=>{
        await render(<LandingPage exampleMap={<p>Example map fixture</p>}/>);
        const steps=host.querySelector('ol[aria-label="How a course works"]')!;
        expect(host.textContent).toContain('An example learning journey.');
        expect(steps.querySelectorAll('li')).toHaveLength(3);expect(steps.querySelectorAll('svg')).toHaveLength(1);expect([...steps.querySelectorAll('[data-node]')].map(node=>node.getAttribute('data-node'))).toEqual(['done','current','todo']);
        expect(steps.querySelectorAll('[data-path-line="solid"]')).toHaveLength(2);
        expect(steps.querySelectorAll('[data-path-line="dashed"]')).toHaveLength(2);
        expect(steps.querySelector('button, a, input, [aria-current], [role="progressbar"]')).toBeNull();
        expect(steps.querySelector('svg')?.closest('[aria-hidden="true"]')).not.toBeNull();
        for(const title of ['Design your course','Assess understanding','Follow learner progress'])expect(host.textContent).toContain(title);
        expect([...host.querySelectorAll('a')].find(a=>a.textContent==='Already an instructor? Sign in')?.getAttribute('href')).toBe('/login');
        expect(host.querySelectorAll('footer')).toHaveLength(1);
    });
    it.each(['CONTENT','DEADLINE','RESULT','REPLY','RECOMMENDATION','GRADING',undefined] as const)('renders typed inbox semantics without message inference: %s',async type=>{
        const mark=vi.fn(),message='Legacy-looking <script>text</script>\n'+ 'Full message '.repeat(70);
        await render(<NotificationItem notification={{id:'n',type,message,read:false,createdAtLabel:'10:00',dayGroup:'Today'}} onMarkRead={mark}/>);
        expect(host.querySelector('h3 > span')?.textContent).toBe(notificationPresentation(type).label);expect(host.querySelector('[data-notification-message]')?.textContent).toBe(message);
        expect(getComputedStyle(host.querySelector('[data-notification-message]')!).fontWeight).toBe('400');
        expect(host.querySelector('script,a')).toBeNull();expect(host.textContent).toContain('Unread');expect(mark).not.toHaveBeenCalled();
        await click([...host.querySelectorAll('button')].find(b=>b.textContent==='Mark as read')!);expect(mark).toHaveBeenCalledExactlyOnceWith('n');
    });
});

describe('PR344 syntax and source fidelity', () => {
    it('preserves nested syntax rendering, sibling keys and inert source through explicit map callbacks', async () => {
        const code = '\t<>&\n token!';
        const tree: RootContent[] = [{ type: 'text', value: '\t<>&\n ' }, {
            type: 'element', tagName: 'span', properties: { className: ['hljs-keyword', 'bad class'], onClick: 'evil()' },
            children: [{ type: 'text', value: 'to' }, { type: 'element', tagName: 'span', properties: { className: ['hljs-title'] }, children: [{ type: 'text', value: 'ken' }] }],
        }, { type: 'element', tagName: 'span', properties: {}, children: [{ type: 'text', value: '!' }] }];
        const rendered = renderCode(code, tree) as React.ReactNode[];
        expect(rendered.filter(isValidElement).map(node => node.key)).toEqual(['1', '2']);
        const children = isValidElement<{ children: React.ReactNode[] }>(rendered[1]) ? rendered[1].props.children : [];
        expect(children.filter(isValidElement).map(node => node.key)).toEqual(['1']);
        await render(<pre><code>{rendered}</code></pre>);
        expect(host.querySelector('code')?.textContent).toBe(code);
        expect(host.querySelector('.hljs-keyword > .hljs-title')?.textContent).toBe('ken');
        expect(host.querySelector('[onclick], script, img, .bad')).toBeNull();
        expect(renderCode('different source', tree)).toBe('different source');
    });
    it('opts Lesson body/text materials and preview into 80ch while preserving the shared Markdown default', async () => {
        await render(<><LiveLessonContent markdown="Lesson body prose." materials={[{ id: 'text', title: 'Text material', publicationStatus: 'published', materialType: 'text', textContent: 'Lesson material prose.' }]}
            download={vi.fn()} isCurrent={() => true} /><MarkdownRenderer markdown="Assignment or authoring prose." />
            <LessonContent blocks={[{ kind: 'paragraph', text: 'Lesson preview prose.' }]} /></>);
        expect([...host.querySelectorAll('[data-markdown] > p')].map(p => getComputedStyle(p).maxWidth)).toEqual([presentationTokens.lessonProseMeasure, presentationTokens.lessonProseMeasure, '70ch']);
        const preview = [...host.querySelectorAll('p')].find(p => p.textContent === 'Lesson preview prose.')!;
        expect(getComputedStyle(preview).maxWidth).toBe(presentationTokens.lessonProseMeasure);
    });
    it('uses the specified filled Markdown quote surface without a colored border', async () => {
        await render(<MarkdownRenderer markdown="> A quoted explanation." />);
        const quote = host.querySelector('blockquote')!, style = getComputedStyle(quote);
        expect(quote.textContent).toBe('A quoted explanation.');
        expect(style.backgroundColor).toBe(roles.bg.fill); expect(style.borderRadius).toBe(`${radius.sm}px`);
        expect(Number.parseFloat(style.borderLeftWidth) || 0).toBe(0);
    });
    it('gives authored quote links the tinted-ground foreground without changing ordinary prose links', async () => {
        await render(<MarkdownRenderer markdown={'[Ordinary prose](/courses)\n\n> [Quoted link](/courses)\n>\n> > [Nested quote link](/courses)'} />);
        const quotes = [...host.querySelectorAll('blockquote')];
        expect(quotes).toHaveLength(2);
        for (const quote of quotes) {
            expect(getComputedStyle(quote).getPropertyValue('--cm-link-foreground')).toBe(roles.accent.linkOnTint);
            expect(quote.querySelector('a')?.getAttribute('href')).toBe('/courses');
        }
        expect(getComputedStyle(host.querySelector('[data-markdown] > p')!).getPropertyValue('--cm-link-foreground')).toBe('');
    });
    it.each(['missing', 'startup error', 'message error', 'timeout'])('keeps the source intact on worker %s', async failure => {
        const { HighlightedCode } = await import('./codeHighlight');
        const workers: GrammarWorker[] = [];
        vi.stubGlobal('Worker', failure === 'missing' ? undefined : class extends GrammarWorker {
            constructor() { super(); workers.push(this); }
            postMessage() { /* The test owns completion. */ }
        });
        vi.useFakeTimers();
        try {
            await render(<pre><HighlightedCode code="const intact = 1;" language="js" /></pre>);
            expect(host.querySelector('pre')?.textContent).toBe('const intact = 1;');
            await act(async () => {
                if (failure === 'startup error') workers[0].onerror?.(new Event('error'));
                if (failure === 'message error') workers[0].onmessageerror?.(new Event('messageerror'));
                if (failure === 'timeout') vi.advanceTimersByTime(1000);
            });
            expect(host.querySelector('pre')?.textContent).toBe('const intact = 1;'); expect(host.querySelector('span')).toBeNull();
            if (workers.length) expect(workers[0].terminated).toBe(true);
        } finally { vi.useRealTimers(); }
    });
    it('does not start queued workers while a whole question is being removed', async () => {
        const { HighlightedCode } = await import('./codeHighlight');
        const workers: GrammarWorker[] = [];
        vi.stubGlobal('Worker', class extends GrammarWorker {
            constructor() { super(); workers.push(this); }
            postMessage() { /* Leave the first job active until unmount. */ }
        });
        await render(<>{['one', 'two', 'three'].map(code => <HighlightedCode key={code} code={code} language="c" />)}</>);
        await render(null);
        expect(workers).toHaveLength(1);
        expect(workers[0].terminated).toBe(true);
    });
    it('continues with surviving samples in order after the active sample disappears', async () => {
        const { HighlightedCode } = await import('./codeHighlight');
        const started: string[] = [];
        vi.stubGlobal('Worker', class extends GrammarWorker {
            postMessage(job: Parameters<GrammarWorker['postMessage']>[0]) {
                started.push(job.code);
                if (job.code !== 'pending') super.postMessage(job);
            }
        });
        const view = (codes: string[]) => <>{codes.map(code => <HighlightedCode key={code} code={code} language="c" />)}</>;
        await render(view(['pending', 'int a;', 'int b;']));
        expect(started).toEqual(['pending']);
        await render(view(['int a;', 'int b;']));
        expect(started).toEqual(['pending', 'int a;', 'int b;']);
        expect(host.textContent).toBe('int a;int b;');
    });
    it('serializes grammar work, cancels queued/unmounted jobs and ignores superseded messages', async () => {
        const { HighlightedCode } = await import('./codeHighlight');
        const workers: Array<GrammarWorker & { jobs: Array<{ id: number; code: string; language: string }> }> = [];
        vi.stubGlobal('Worker', class extends GrammarWorker {
            jobs: Array<{ id: number; code: string; language: string }> = [];
            constructor() { super(); workers.push(this); }
            postMessage(job: typeof this.jobs[number]) { this.jobs.push(job); }
        });
        const view = (code: string, queued: boolean) => <><pre><HighlightedCode code={code} language="js" /></pre>
            {queued && <pre><HighlightedCode code="queued" language="js" /></pre>}</>;
        await render(view('old', true)); expect(workers).toHaveLength(1); expect(workers[0].jobs).toHaveLength(1);
        await render(view('old', false)); // Cancelling the waiting sample creates no worker.
        expect(workers).toHaveLength(1);
        await render(view('new', false)); expect(workers[0].terminated).toBe(true); expect(workers).toHaveLength(2);
        await act(async () => workers[0].onmessage?.(new MessageEvent('message', { data: { id: workers[0].jobs[0].id, tree: [{ type: 'text', value: 'old' }] } })));
        expect(host.querySelector('pre')?.textContent).toBe('new');
        await act(async () => workers[1].onmessage?.(new MessageEvent('message', { data: { id: workers[1].jobs[0].id, tree: [{ type: 'element', tagName: 'span', properties: { className: ['hljs-keyword'] }, children: [{ type: 'text', value: 'new' }] }] } })));
        expect(host.querySelector('.hljs-keyword')?.textContent).toBe('new'); expect(workers[1].terminated).toBe(true);
        await render(view('unmounted', false)); const last = workers.at(-1)!;
        await render(null); expect(last.terminated).toBe(true);
        await act(async () => last.onmessage?.(new MessageEvent('message', { data: { id: last.jobs[0].id, tree: [{ type: 'text', value: 'unmounted' }] } })));
        expect(host.querySelector('pre')).toBeNull();
    });
    it.each(['failure', 'unexpected node', 'source mismatch'])('falls back to intact text on highlighter %s', async kind => {
        vi.doMock('lowlight', () => ({ createLowlight: () => ({ registerAlias: () => undefined, registered: () => true,
            highlight: () => {
                if (kind === 'failure') throw new Error('Tokenizer failed');
                return { children: kind === 'source mismatch' ? [{ type: 'text', value: 'changed' }]
                    : [{ type: 'element', tagName: 'img', properties: { src: 'https://evil.test' }, children: [{ type: 'text', value: 'source' }] }] };
            } }) }));
        vi.resetModules();
        try {
            const { tokenizeCode } = await import('./codeHighlight.worker'), { renderCode } = await import('./codeHighlight');
            expect(renderCode('source', tokenizeCode('source', 'js'))).toBe('source');
        }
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

describe('PR343 unified resource navigation', () => {
    it.each(['pending', 'failed'])('withdraws page-zero actions when fresh bounds are empty and recovery is %s', async phase => {
        let empty = false;
        const read = vi.fn((page: number) => {
            if (!empty) return page ? Promise.reject(new ApiError('network', 'Unavailable')) : Promise.resolve({ content: ['old'], totalPages: 2 });
            if (page) return Promise.resolve({ content: [], totalPages: 0 });
            return phase === 'failed' ? Promise.reject(new ApiError('network', 'Unavailable')) : new Promise<{ content: string[]; totalPages: number }>(() => {});
        });
        await render(<PagedGuidanceGroup identity="empty-recovery" title="Results" read={read} entry={id => row(id)} />);
        empty = true; await click(button('Next entry'));
        expect(host.textContent).toContain('Reason old');
        expect(host.querySelector('[data-guidance-action]')).toBeNull();
    });
    it('revalidates an interrupted cached activation after cancelling the following miss', async () => {
        type Page = { content: string[]; totalPages: number };
        const pending: { page: number; signal: AbortSignal; finish: (data: Page) => void }[] = [];
        let activations = 0;
        const read = vi.fn((page: number, options: { signal: AbortSignal }) => {
            if (page === 0 || page === 1 && ++activations === 1) return Promise.resolve({ content: page ? ['b', 'c'] : ['a'], totalPages: 3 });
            return new Promise<Page>(finish => pending.push({ page, signal: options.signal, finish }));
        });
        await render(<PagedGuidanceGroup identity="interrupted" title="Results" read={read} entry={id => row(id)} />);
        await click(button('Next entry'));
        expect(host.textContent).toContain('Reason b');
        const interrupted = pending.find(task => task.page === 1)!;
        await click(button('Next entry')); await click(button('Next entry'));
        expect(host.querySelector('[aria-busy="true"]')).not.toBeNull();
        expect(interrupted.signal.aborted).toBe(true);
        await click(button('Previous entry'));
        expect(host.textContent).toContain('Reason c');
        expect(pending.find(task => task.page === 2)!.signal.aborted).toBe(true);
        expect(read.mock.calls.filter(([page]) => page === 1)).toHaveLength(3);
        await act(async () => interrupted.finish({ content: ['obsolete'], totalPages: 3 }));
        expect(host.textContent).not.toContain('obsolete');
        await act(async () => pending.filter(task => task.page === 1).at(-1)!.finish({ content: ['fresh-b', 'c'], totalPages: 3 }));
        await click(button('Previous entry'));
        expect(host.querySelector('[data-guidance-action]')?.getAttribute('href')).toBe('/courses/fresh-b');
    });
    it.each(['pending', 'failed'])('allows an earlier valid page during %s bounds recovery without resuming the removed snapshot', async phase => {
        let shrink = false, recoverySignal!: AbortSignal;
        const read = vi.fn((page: number, options: { signal: AbortSignal }) => {
            if (!shrink && page === 3) return Promise.reject(new ApiError('network', 'Unavailable'));
            if (shrink && page === 1) {
                recoverySignal = options.signal;
                return phase === 'failed' ? Promise.reject(new ApiError('network', 'Unavailable')) : new Promise<{ content: string[]; totalPages: number }>(() => {});
            }
            return Promise.resolve({ content: shrink ? page === 0 ? ['fresh-a', 'fresh-b'] : [] : [`page-${page}`], totalPages: shrink ? 2 : 4 });
        });
        await render(<PagedGuidanceGroup identity="recovery-fallback" title="Results" read={read} entry={id => row(id)} />);
        await click(button('Next entry')); await click(button('Next entry'));
        shrink = true; await click(button('Next entry'));
        expect(host.textContent).toContain('Reason page-2');
        expect(host.querySelector('[data-guidance-action]')).toBeNull();
        expect(button('Previous entry').getAttribute('aria-disabled')).toBe('false');
        const ownedRecovery = recoverySignal;
        await click(button('Previous entry'));
        expect(ownedRecovery.aborted).toBe(true);
        expect(host.querySelector('[data-guidance-page]')?.getAttribute('data-guidance-page')).toBe('0');
        expect(host.querySelector('[data-guidance-body]')?.textContent).toBe('Reason fresh-b');
    });
    it('resets reserved card height when root rem size changes while inherited element metrics stay fixed', async () => {
        const prior = document.documentElement.style.fontSize;
        let height = 100, notify!: ResizeObserverCallback;
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ width: 300, height } as DOMRect));
        vi.stubGlobal('ResizeObserver', class { constructor(callback: ResizeObserverCallback) { notify = callback; } observe() {} disconnect() {} });
        try {
            document.documentElement.style.fontSize = '16px';
            await render(<div style={{ fontSize: '16px' }}><GuidanceViewport reserve><div data-test-card style={{ fontSize: '1rem' }}>Guidance</div></GuidanceViewport></div>);
            const viewport = host.querySelector('[data-test-card]')!.parentElement!.parentElement!;
            expect(getComputedStyle(viewport).minHeight).toBe('100px');
            document.documentElement.style.fontSize = '32px'; height = 200;
            await act(async () => notify([], {} as ResizeObserver));
            expect(getComputedStyle(viewport).minHeight).toBe('200px');
            document.documentElement.style.fontSize = '16px'; height = 198;
            await act(async () => notify([], {} as ResizeObserver));
            // WebKit can report the root change before descendant rem layout finishes.
            height = 100;
            await act(async () => notify([], {} as ResizeObserver));
            expect(getComputedStyle(viewport).minHeight).toBe('100px');
        } finally { document.documentElement.style.fontSize = prior; }
    });
    it('retains prior-card height while accepting current content changes and discarding old typography geometry', async () => {
        const prior = document.documentElement.style.fontSize;
        let height = 100, notify!: ResizeObserverCallback;
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ width: 300, height } as DOMRect));
        vi.stubGlobal('ResizeObserver', class { constructor(callback: ResizeObserverCallback) { notify = callback; } observe() {} disconnect() {} });
        const view = (id: string, text = 'Guidance') => <GuidanceViewport reserve><div data-guidance-entry={id}>{text}</div></GuidanceViewport>;
        try {
            document.documentElement.style.fontSize = '16px';
            await render(view('tall'));
            const viewport = host.querySelector('[data-guidance-entry]')!.parentElement!.parentElement!;
            await render(view('short')); height = 50; await act(async () => notify([], {} as ResizeObserver));
            expect(getComputedStyle(viewport).minHeight).toBe('100px');
            height = 150; await act(async () => notify([], {} as ResizeObserver));
            expect(getComputedStyle(viewport).minHeight).toBe('150px');
            await render(view('short', 'Updated current content')); height = 50;
            await act(async () => notify([], {} as ResizeObserver));
            expect(getComputedStyle(viewport).minHeight).toBe('100px');
            document.documentElement.style.fontSize = '32px'; await render(view('new-font-and-entry')); height = 80;
            await act(async () => notify([], {} as ResizeObserver));
            expect(getComputedStyle(viewport).minHeight).toBe('80px');
        } finally { document.documentElement.style.fontSize = prior; }
    });
    it('shows a warmed boundary immediately while revalidating, then uses only the fresh response position and destination', async () => {
        let finish!: (value: { content: string[]; page: number; size: number; totalElements: number; totalPages: number }) => void;
        let reads = 0;
        const read = vi.fn((page: number) => page === 1 && ++reads === 2 ? new Promise<Parameters<typeof finish>[0]>(resolve => { finish = resolve; })
            : Promise.resolve({ content: page ? ['d'] : ['a', 'b', 'c'], page, size: 3, totalElements: 4, totalPages: 2 }));
        await render(<PagedGuidanceGroup identity="warm" title="Deadlines" read={read} entry={id => row(id)} allRowsEligible />);
        await click(button('Next entry')); await click(button('Next entry'));
        const nav = host.querySelector('nav'), next = button('Next entry'); next.focus();
        await click(next);
        expect(host.querySelector('[data-guidance-body]')?.textContent).toBe('Reason d');
        expect(host.querySelector('[aria-busy="true"]')).toBeNull();
        expect(host.textContent).not.toContain('Loading');
        expect(host.querySelector('nav')).toBe(nav); expect(document.activeElement).toBe(next);
        expect(host.querySelector('nav [role="status"]')?.textContent).toBe('4 of 4');
        await act(async () => finish({ content: ['fresh-d', 'e'], page: 1, size: 3, totalElements: 5, totalPages: 2 }));
        expect(host.querySelector('nav [role="status"]')?.textContent).toBe('4 of 5');
        expect(host.querySelector('[data-guidance-action]')?.getAttribute('href')).toBe('/courses/fresh-d');
        expect(read.mock.calls.map(call => call[0])).toEqual([0, 1, 1, 0]);
    });
    it('bounds prefetch to immediate neighbours, never crawls speculative pages, and evicts distant snapshots', async () => {
        const read = vi.fn(async (page: number) => ({ content: [`item-${page}`], totalPages: 1000 }));
        await render(<PagedGuidanceGroup identity="bounded" title="Results" read={read} entry={id => row(id)} />);
        expect(read.mock.calls.map(call => call[0])).toEqual([0, 1]);
        await click(button('Next entry')); expect(read.mock.calls.map(call => call[0])).toEqual([0, 1, 1, 2]);
        await click(button('Next entry')); expect(read.mock.calls.map(call => call[0])).toEqual([0, 1, 1, 2, 2, 3]);
        await click(button('Previous entry')); expect(read.mock.calls.map(call => call[0])).toEqual([0, 1, 1, 2, 2, 3, 1, 0]);
    });
    it('invalidates incompatible cached bounds before a held shrink recovery and cannot resume the removed page', async () => {
        let shrink = false, finish!: (value: { content: string[]; page: number; size: number; totalElements: number; totalPages: number }) => void;
        const read = vi.fn((page: number) => shrink && page === 0 ? new Promise<Parameters<typeof finish>[0]>(resolve => { finish = resolve; })
            : Promise.resolve({ content: shrink ? [] : page ? ['d'] : ['a', 'b', 'c'], page, size: 3, totalElements: shrink ? 2 : 4, totalPages: shrink ? 1 : 2 }));
        await render(<PagedGuidanceGroup identity="shrinking" title="Deadlines" read={read} entry={id => row(id)} allRowsEligible />);
        await click(button('Next entry')); await click(button('Next entry'));
        shrink = true; await click(button('Next entry'));
        expect(host.querySelector('[data-guidance-body]')?.textContent).toBe('Reason d');
        expect(host.querySelector('[aria-busy="true"]')).not.toBeNull();
        expect(host.querySelector('nav [role="status"]')?.textContent).toBe('Loading entries…');
        expect(button('Previous entry').getAttribute('aria-disabled')).toBe('true');
        expect(button('Next entry').getAttribute('aria-disabled')).toBe('true');
        await click(button('Previous entry'));
        expect(read.mock.calls.map(call => call[0])).toEqual([0, 1, 1, 0]);
        await act(async () => finish({ content: ['fresh-a', 'fresh-b'], page: 0, size: 3, totalElements: 2, totalPages: 1 }));
        expect(host.querySelector('[data-guidance-body]')?.textContent).toBe('Reason fresh-a');
        expect(host.querySelector('nav [role="status"]')?.textContent).toBe('1 of 2');
    });
    it('keeps speculative failure quiet and retains the current card on an explicit miss until retry succeeds', async () => {
        let fail = true;
        const read = vi.fn(async (page: number) => {
            if (page && fail) throw new ApiError('network', 'Unavailable');
            return { content: page ? ['c'] : ['a', 'b'], totalPages: 2 };
        });
        await render(<PagedGuidanceGroup identity="failure" title="Results" read={read} entry={id => row(id)} />);
        expect(host.querySelector('[role="alert"]')).toBeNull();
        await click(button('Next entry')); await click(button('Next entry'));
        expect(host.textContent).toContain('Reason b'); expect(host.querySelector('[role="alert"]')).not.toBeNull();
        fail = false; await click([...host.querySelectorAll('button')].find(node => node.textContent === 'Try again')!);
        expect(host.textContent).toContain('Reason c'); expect(host.querySelector('[role="alert"]')).toBeNull();
    });
    it.each([403, 404])('clears cached and displayed content after foreground access refusal %s', async status => {
        let refuse = false;
        const read = vi.fn(async (page: number) => {
            if (refuse) throw new ApiError('http', 'Unavailable', status);
            return { content: page ? ['b'] : ['a'], totalPages: 2 };
        });
        await render(<PagedGuidanceGroup identity="refusal" title="Results" read={read} entry={id => row(id)} />);
        refuse = true; await click(button('Next entry'));
        expect(host.querySelector('[data-guidance-body]')).toBeNull(); expect(host.querySelector('[role="alert"]')).not.toBeNull();
        expect(button('Previous entry').getAttribute('aria-disabled')).toBe('false');
        await click(button('Previous entry'));
        expect(host.querySelector('[data-guidance-body]')).toBeNull();
    });
    it('aborts speculative work on identity replacement and never admits its late data into the new session', async () => {
        let finish!: (value: { content: string[]; totalPages: number }) => void, signal!: AbortSignal;
        const oldRead = vi.fn((page: number, options: { signal: AbortSignal }) => page === 0 ? Promise.resolve({ content: ['old'], totalPages: 2 })
            : new Promise<{ content: string[]; totalPages: number }>(resolve => { signal = options.signal; finish = resolve; }));
        const entry = (id: string) => row(id);
        await render(<PagedGuidanceGroup identity="old" title="Results" read={oldRead} entry={entry} />);
        const read = vi.fn(async () => ({ content: ['new'], totalPages: 1 }));
        await render(<PagedGuidanceGroup identity="new" title="Results" read={read} entry={entry} />);
        expect(signal.aborted).toBe(true);
        await act(async () => finish({ content: ['obsolete'], totalPages: 2 }));
        expect(host.textContent).toContain('Reason new'); expect(host.textContent).not.toContain('obsolete');
    });
    it('uses a global ordinal through a partial final page in both directions, with bounded prefetch and fresh activation reads', async () => {
        const read = vi.fn(async (page: number) => ({ content: page === 0 ? ['a', 'b', 'c'] : ['d'], page, size: 3, totalElements: 4, totalPages: 2 }));
        await render(<PagedGuidanceGroup identity="global" title="Deadlines" read={read} entry={id => row(id, 'Deadlines', 'butter')} allRowsEligible />);
        const status = () => host.querySelector('nav [role="status"]')?.textContent;
        expect(status()).toBe('1 of 4');
        for (const expected of ['2 of 4', '3 of 4', '4 of 4']) { await click(button('Next entry')); expect(status()).toBe(expected); }
        expect(host.querySelector('[data-guidance-body]')?.textContent).toBe('Reason d');
        expect(button('Next entry').getAttribute('aria-disabled')).toBe('true');
        for (const expected of ['3 of 4', '2 of 4', '1 of 4']) { await click(button('Previous entry')); expect(status()).toBe(expected); }
        expect(read.mock.calls.map(call => call[0])).toEqual([0, 1, 1, 0]);
    });
    it('does not combine counts from different response snapshots or substitute a filtered raw total', async () => {
        const read = vi.fn(async (page: number) => ({ content: page === 0 ? ['a', 'b', 'c'] : ['d', 'e', 'f'], page, size: 3, totalElements: page === 0 ? 4 : 7, totalPages: page === 0 ? 2 : 3 }));
        const entry = (id: string) => row(id, 'Results', 'mint');
        await render(<PagedGuidanceGroup identity="changing" title="Results" read={read} entry={entry} allRowsEligible />);
        await click(button('Next entry')); await click(button('Next entry')); await click(button('Next entry'));
        expect(host.querySelector('nav [role="status"]')?.textContent).toBe('4 of 7');
        await render(<PagedGuidanceGroup identity="filtered" title="Results" read={read} entry={id => id === 'b' ? null : entry(id)} />);
        expect(host.querySelector('nav [role="status"]')?.textContent).toBe('Browse items');
        expect(host.textContent).not.toMatch(/\d of \d/);
    });
    it.each(['next', 'previous'])('retains the resolved boundary entry after a same-page read: %s', async direction => {
        const pages = [['a', 'b'], ['c', 'd']];
        const read = vi.fn(async (page: number) => ({ content: pages[page], totalPages: 2 }));
        const entry = (id: string) => row(id, 'Results', 'mint');
        const view = (reader = read) => <PagedGuidanceGroup identity="resource" title="Results" read={reader} entry={entry} />;
        await render(view());
        await click(button('Next entry')); await click(button('Next entry'));
        if (direction === 'previous') await click(button('Previous entry'));
        const selected = direction === 'previous' ? 'b' : 'c';
        expect(host.querySelector('[data-guidance-body]')?.textContent).toBe(`Reason ${selected}`);
        const reread = vi.fn(async (page: number) => ({ content: page === 0 ? ['a', 'b', 'new'] : ['new', 'c', 'd'], totalPages: 2 }));
        await render(view(reread));
        expect(host.querySelector('[data-guidance-body]')?.textContent).toBe(`Reason ${selected}`);
        expect(reread.mock.calls.map(call => call[0])).toEqual(direction === 'previous' ? [0, 1] : [1, 0]);
    });
    it('enters the last eligible entry when a Previous boundary read recovers shrinking bounds', async () => {
        let shrunk = false;
        const read = vi.fn(async (page: number) => shrunk
            ? { content: page === 0 ? ['a', 'b'] : [], totalPages: 1 }
            : { content: [['a', 'b'], ['c'], ['d']][page], totalPages: 3 });
        await render(<PagedGuidanceGroup identity="resource" title="Results" read={read} entry={id => row(id, 'Results', 'mint')} />);
        await click(button('Next entry')); await click(button('Next entry')); await click(button('Next entry'));
        expect(host.querySelector('[data-guidance-body]')?.textContent).toBe('Reason d');
        shrunk = true; await click(button('Previous entry'));
        expect(host.querySelector('[data-guidance-body]')?.textContent).toBe('Reason b');
        expect(read.mock.calls.map(call => call[0])).toEqual([0, 1, 1, 2, 2, 1, 0]);
        await click(button('Previous entry'));
        expect(host.querySelector('[data-guidance-body]')?.textContent).toBe('Reason a');
    });
    it('retains every eligible item and its semantic family across filtered-empty and mixed pages', async () => {
        const pages = [['a', 'hidden', 'b'], ['hidden'], ['c', 'd']];
        const read = vi.fn(async (page: number) => ({ content: pages[page], totalPages: 3 }));
        const entry = (id: string) => id === 'hidden' ? null : row(id, id === 'c' ? 'Reply' : 'Result', id === 'c' ? 'sky' : 'mint');
        await render(<PagedGuidanceGroup identity="resource" title="Task updates" read={read} entry={entry} />);
        expect(read.mock.calls.map(call => call[0])).toEqual([0, 1]);
        expect(host.textContent).toContain('Browse items');
        await click(button('Next entry')); expect(host.textContent).toContain('Reason b');
        expect(read).toHaveBeenCalledTimes(2);
        await click(button('Next entry')); expect(host.textContent).toContain('No eligible items');
        expect(host.textContent).not.toContain('1 of 0');
        await click(button('Next entry')); expect(host.textContent).toContain('Reason c');
        expect(host.querySelector('[data-guidance-tone]')?.getAttribute('data-guidance-tone')).toBe('sky');
        await click(button('Next entry')); expect(host.textContent).toContain('Reason d');
        expect(button('Next entry').getAttribute('aria-disabled')).toBe('true');
        await click(button('Next entry')); expect(read).toHaveBeenCalledTimes(5);
        await click(button('Previous entry')); expect(host.textContent).toContain('Reason c');
        await click(button('Previous entry')); expect(host.textContent).toContain('No eligible items');
        await click(button('Previous entry')); expect(host.textContent).toContain('Reason b');
        expect(read.mock.calls.map(call => call[0])).toEqual([0, 1, 1, 2, 2, 1, 0, 0]);
        await click(button('Previous entry')); expect(host.textContent).toContain('Reason a');
        expect(button('Previous entry').getAttribute('aria-disabled')).toBe('true');
    });
    it('guards repeated boundary activation while retaining a cancellable previous direction and discarding obsolete reads', async () => {
        let finish!: (value: { content: string[]; totalPages: number }) => void;
        let signal!: AbortSignal;
        const read = vi.fn((page: number, options: { signal: AbortSignal }) => page === 0
            ? Promise.resolve({ content: ['a', 'b'], totalPages: 2 })
            : new Promise<{ content: string[]; totalPages: number }>(resolve => { signal = options.signal; finish = resolve; }));
        await render(<PagedGuidanceGroup identity="resource" title="Results" read={read} entry={id => row(id, 'Results', 'mint')} />);
        await click(button('Next entry'));
        const next = button('Next entry');
        await act(async () => { next.click(); next.click(); next.click(); });
        expect(read.mock.calls.map(call => call[0])).toEqual([0, 1]);
        expect(host.textContent).toContain('Reason b');
        expect(host.querySelector('[data-guidance-body]')).not.toBeNull();
        expect(host.querySelector('.MuiSkeleton-root')).toBeNull();
        await click(button('Previous entry')); expect(signal.aborted).toBe(true);
        expect(host.textContent).toContain('Reason b');
        await act(async () => finish({ content: ['obsolete'], totalPages: 2 }));
        expect(host.textContent).not.toContain('obsolete');
        expect(read.mock.calls.map(call => call[0])).toEqual([0, 1]);
    });
});


describe('PR366 CourseMark enhancement', () => {
    it.each([
        ['C# Programming Fundamentals', 'csharp'], ['Object-Oriented C# and .NET', 'csharp'],
        ['C Sharp', 'csharp'], ['csharp', 'csharp'], ['C# Pointers', 'csharp'],
        ['Java Programming Fundamentals', 'java'], ['Java 25', 'java'],
        ['JavaScript DOM and Events', 'javascript'], ['Modern JAVASCRIPT Programming', 'javascript'],
        ['SQL and Relational Database Fundamentals', 'sql'], ['SQL Joins and Advanced Queries', 'sql'], ['(sql)', 'sql'],
    ] as const)('recognizes the explicit language in %s', (title, expected) => {
        expect(courseLanguage({ title, description: 'Python examples.' })).toBe(expected);
    });
    it.each([
        'Java and JavaScript', 'C# / C++', 'C# and C', 'Python and SQL', 'SQL and JavaScript',
        'SQL with Go', 'C# and Kotlin', 'Java with Rust', 'C++17', 'C+++',
        'MySQL', 'PostgreSQL', 'SQLite', 'NoSQL', 'PL/SQL', 'T-SQL', 'SQL Server', 'SQL-92', 'C#12',
    ])('keeps ambiguous or unsupported title evidence authoritative in %s', title => {
        expect(courseLanguage({ title, description: 'Python examples.' })).toBeNull();
    });
    it.each(['CSharpener', 'C#sharp', 'JavaScriptCore', 'JavaBeans', 'sqlalchemy', 'Sequel', 'JS', '.NET'])
        ('does not infer a language from the larger name or abbreviation %s', title => {
            expect(courseLanguage({ title })).toBeNull();
        });
    it('uses description only without title language evidence', () => {
        expect(courseLanguage({ title: 'Relational queries', description: 'Practice SQL joins.' })).toBe('sql');
        expect(courseLanguage({ title: 'Programming', description: 'Java versus JavaScript.' })).toBeNull();
        expect(courseLanguage({ title: 'SQL fundamentals', description: 'Compare with Python.' })).toBe('sql');
    });
    it('recognizes all 24 unchanged expanded-catalogue courses through the shared registry', () => {
        const catalogue = JSON.parse(readFileSync(resolve(process.cwd(), '../sample-data/expanded-v1/catalogue.json'), 'utf8'));
        expect(catalogue.courses.map(courseLanguage)).toEqual([
            'python', 'python', 'python', 'cpp', 'cpp', 'cpp', 'c', 'c', 'java', 'java', 'java',
            'javascript', 'javascript', 'javascript', 'typescript', 'typescript', 'csharp', 'csharp',
            'sql', 'sql', 'python', 'cpp', 'java', 'csharp',
        ]);
        expect(new Set(Object.keys(COURSE_LOGOS))).toEqual(new Set(['python', 'typescript', 'c', 'cpp', 'csharp', 'java', 'javascript', 'sql']));
    });
    it('retains the pinned reference SVGs and upstream notices', () => {
        const expected = {'csharp': '0c956bdcaa16596dbd4599260d66da92b8d371097a52128e468e846b6ea316a7', 'java': '3fdfcb73b493e734aa260d2beca9c718cb05f0ce0cf2d5b2403a91a37ac99804', 'javascript': 'a70a3d8d36ea6b0e614a04ec30d5a4fb2bf36d515492cb84050ded2b84d14393'};
        for (const [language, hash] of Object.entries(expected)) {
            const bytes = readFileSync(resolve(process.cwd(), `src/shared/components/course-logo-${language}.svg`));
            expect(createHash('sha256').update(bytes).digest('hex')).toBe(hash);
        }
        const javascript = readFileSync(resolve(process.cwd(), 'src/shared/components/course-logo-javascript.svg'), 'utf8');
        expect(javascript).toContain('Christopher Williams'); expect(javascript).toContain('Manuel Strehl');
        expect(javascript).toContain('Permission is hereby granted');
        const sql = readFileSync(resolve(process.cwd(), 'src/shared/components/course-logo-sql.svg'), 'utf8');
        expect(sql).toContain('Original non-brand SQL language identifier');
        expect(sql).not.toMatch(/<(?:script|text|image|foreignObject)\b|(?:href|filter)=/);
    });
});


describe('PR366 SQL language evidence', () => {
    it.each(['Python', 'C', 'C++', 'C#', 'Java', 'JavaScript', 'TypeScript'])
        ('keeps slash-separated %s/SQL ambiguous in either order', language => {
            for (const title of [`${language}/SQL Fundamentals`, `SQL/${language} Fundamentals`]) {
                expect(courseLanguage({ title, description: 'Python examples.' })).toBeNull();
                expect(courseLanguage({ title: 'Programming', description: title })).toBeNull();
            }
        });
    it.each(['PL SQL Programming', 'PL    SQL', 'PL\tSQL', 'PL / SQL', 'PL/ SQL', 'PL /SQL'])
        ('retains unsupported dialect evidence in %s', title => {
            expect(courseLanguage({ title, description: 'Python examples.' })).toBeNull();
            expect(courseLanguage({ title: 'Programming', description: title })).toBeNull();
        });
});
