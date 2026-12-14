// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QuizEditorPage } from './QuizEditorPage';
import type { QuestionDraft, QuizDraft } from '../types/courseManagementTypes';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let root: Root, host: HTMLDivElement;
const question: QuestionDraft = { id: 'q1', prompt: 'Which value is printed?', kind: 'single_choice', difficulty: 'easy', skillId: 's1', options: [{ id: 'a', label: 'One', correct: true }, { id: 'b', label: 'Two', correct: false }], usedInQuizzes: 1, usedInAttempts: false };
const initial: QuizDraft = { id: 'quiz1', title: 'Checkpoint', kind: 'practice', timeLimitMinutes: 5, questionIds: [question.id], publication: 'hidden' };
beforeEach(() => { host = document.createElement('div'); document.body.append(host); root = createRoot(host); });
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });
const input = (label: string) => { const node = [...host.querySelectorAll('label')].find(n => n.textContent?.startsWith(label)); return document.getElementById(node!.htmlFor) as HTMLInputElement; };
async function type(label: string, value: string) { await act(async () => { const node = input(label); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(node, value); node.dispatchEvent(new Event('input', { bubbles: true })); }); }
async function submit() { await act(async () => host.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))); }
async function mount(draft = initial) { const onSave = vi.fn(); await act(async () => root.render(<QuizEditorPage initial={draft} questions={[question]} skills={[{ id: 's1', name: 'Variables' }]} onSave={onSave} onCancel={vi.fn()} />)); return onSave; }

describe('preview Quiz validation feedback', () => {
    it.each(['title', 'time'] as const)('announces and focuses repeated invalid %s submissions when questions are present', async field => {
        const onSave = await mount();
        await type(field === 'title' ? 'Quiz title' : 'Time limit', '');
        await submit();
        const summary = host.querySelector<HTMLElement>('[role="alert"]')!;
        expect(host.querySelectorAll('[role="alert"]')).toHaveLength(1);
        expect(summary.textContent).toContain('Fix the highlighted fields');
        expect(document.activeElement).toBe(summary);
        expect(input(field === 'title' ? 'Quiz title' : 'Time limit').getAttribute('aria-invalid')).toBe('true');
        expect(onSave).not.toHaveBeenCalled();
        input(field === 'title' ? 'Quiz title' : 'Time limit').focus();
        await submit();
        expect(document.activeElement).toBe(summary);
        await type(field === 'title' ? 'Quiz title' : 'Time limit', field === 'title' ? 'Updated checkpoint' : '10');
        expect(host.querySelector('[role="alert"]')).toBeNull();
        await submit();
        expect(onSave).toHaveBeenCalledOnce();
    });
    it('associates an empty composition error with the ordered questions without a second live alert', async () => {
        const onSave = await mount({ ...initial, questionIds: [] });
        await submit();
        expect(onSave).not.toHaveBeenCalled();
        expect(host.querySelectorAll('[role="alert"]')).toHaveLength(1);
        const section = host.querySelector('section[aria-labelledby="quiz-order"]')!;
        expect(document.getElementById(section.getAttribute('aria-describedby')!)?.textContent).toBe('Add at least one question.');
    });
});
