// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MaterialForm } from '../components/MaterialForm';
import { AssignmentEditorPage } from './AssignmentEditorPage';
import { LessonEditorPage } from './LessonEditorPage';
import { SkillForm } from '../../skill-graph-editor/components/SkillForm';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let root: Root, host: HTMLDivElement;
beforeEach(() => { host = document.createElement('div'); document.body.append(host); root = createRoot(host); });
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });
async function type(label: string, value: string) { const labelNode = [...document.querySelectorAll('label')].find(n => n.textContent?.startsWith(label))!; const node = document.getElementById(labelNode.htmlFor) as HTMLInputElement; await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(node, value); node.dispatchEvent(new Event('input', { bubbles: true })); }); }
const button = (name: string) => [...document.querySelectorAll('button')].find(n => n.textContent === name)!;

describe('preview authoring validation consistency', () => {
    it.each(['material', 'assignment', 'lesson', 'skill'] as const)('focuses one summary for repeated invalid %s submissions and preserves the draft', async kind => {
        const onSave = vi.fn();
        const element = kind === 'skill' ? <SkillForm skill={null} skills={[]} onSave={onSave} /> : kind === 'material' ? <MaterialForm open onCancel={vi.fn()} onSave={onSave} /> : kind === 'assignment'
            ? <AssignmentEditorPage initial={{ id: 'a', title: 'Task', instructions: 'Explain your reasoning.', deadline: '2026-12-15T12:00', publication: 'hidden' }} lessons={[]} timeZoneLabel="UTC" onSave={onSave} onCancel={vi.fn()} />
            : <LessonEditorPage initial={{ id: 'l', title: 'Reading', content: 'Draft content', materials: [], skillIds: ['s'], publication: 'hidden' }} skills={[{ id: 's', name: 'Variables' }]} courseTitle="Course" onSave={onSave} onLeave={vi.fn()} />;
        await act(async () => root.render(<MemoryRouter>{element}</MemoryRouter>));
        if (kind !== 'material' && kind !== 'skill') await type(kind === 'lesson' ? 'Lesson title' : 'Assignment title', '');
        const saveName = kind === 'skill' ? 'Add skill' : kind === 'material' ? 'Add material' : kind === 'assignment' ? 'Save assignment' : 'Save changes';
        await act(async () => button(saveName).click());
        const summary = document.querySelector('[role="alert"]')!;
        expect(document.querySelectorAll('[role="alert"]')).toHaveLength(1);
        expect(document.activeElement).toBe(summary);
        expect(onSave).not.toHaveBeenCalled();
        button(saveName).focus();
        await act(async () => button(saveName).click());
        expect(document.activeElement).toBe(summary);
        if (kind === 'lesson') expect((document.querySelector('textarea') as HTMLTextAreaElement).value).toBe('Draft content');
        if (kind === 'assignment') expect((document.querySelector('textarea') as HTMLTextAreaElement).value).toBe('Explain your reasoning.');
    });
});
