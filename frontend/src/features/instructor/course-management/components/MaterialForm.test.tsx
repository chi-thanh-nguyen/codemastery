// @vitest-environment jsdom
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MaterialEditorForm } from './MaterialForm';
import { FileUploadField } from '../../../../shared/components/FileUploadField';

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
let root: Root, host: HTMLDivElement;
beforeEach(() => { host = document.createElement('div'); document.body.append(host); root = createRoot(host); });
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });
async function mount() { await act(async () => root.render(<MaterialEditorForm kind="file" locked={false} pending={false} uploading={false} message={null} fields={{}} onSubmit={vi.fn()} onCancel={vi.fn()} onCancelUpload={vi.fn()} onDirty={vi.fn()} />)); }
const dialog = () => document.querySelector('[role="dialog"]')!;
const choose = () => [...dialog().querySelectorAll('button')].find(n => n.textContent === 'Choose a file')!;
async function select(file: File) { await act(async () => { const input = dialog().querySelector<HTMLInputElement>('input[type="file"]')!; Object.defineProperty(input, 'files', { configurable: true, value: [file] }); input.dispatchEvent(new Event('change', { bubbles: true })); }); }
const description = (node: Element) => node.getAttribute('aria-describedby')!.split(' ').map(id => document.getElementById(id)?.textContent).join(' ');

describe('production PDF material validation', () => {
    it('associates standalone submission rejections and replaces stale feedback after a multi-file selection', async () => {
        const onSelect = vi.fn();
        await act(async () => root.render(<FileUploadField label="Submit file" requirements="PDF or ZIP file" state={{ kind: 'rejected', message: 'Choose a non-empty PDF or ZIP file.' }} onSelect={onSelect} />));
        const input = host.querySelector<HTMLInputElement>('input[type="file"]')!, button = host.querySelector('button')!;
        for (const control of [button, input]) {
            expect(control.getAttribute('aria-invalid')).toBe('true');
            expect(description(control)).toContain('Choose a non-empty PDF or ZIP file.');
        }
        for (let attempt = 0; attempt < 2; attempt++) {
            const previous = host.querySelector('[role="status"]')!.firstElementChild;
            await act(async () => { Object.defineProperty(input, 'files', { configurable: true, value: [new File(['a'], 'a.pdf'), new File(['b'], 'b.pdf')] }); input.dispatchEvent(new Event('change', { bubbles: true })); });
            expect(host.querySelector('[role="status"]')?.textContent).toBe('Choose one file at a time.');
            expect(description(button)).toContain('Choose one file at a time.');
            expect(host.querySelector('[role="status"]')!.firstElementChild).not.toBe(previous);
        }
        expect(onSelect).not.toHaveBeenCalled();
        await act(async () => { Object.defineProperty(input, 'files', { configurable: true, value: [new File(['pdf'], 'valid.pdf')] }); input.dispatchEvent(new Event('change', { bubbles: true })); });
        expect(onSelect).toHaveBeenCalledOnce();
        await act(async () => root.render(<FileUploadField label="Submit file" requirements="PDF or ZIP file" state={{ kind: 'accepted', fileName: 'valid.pdf' }} onSelect={onSelect} />));
        expect(button.hasAttribute('aria-invalid')).toBe(false);
        expect(description(button)).toBe('PDF or ZIP file');
        expect(host.textContent).not.toContain('Choose one file at a time.');
        expect(host.querySelectorAll('[role="alert"]')).toHaveLength(0);
    });
    it('announces one focused summary and links non-live empty-file feedback to both selection controls', async () => {
        await mount(); await select(new File([], 'empty.pdf', { type: 'application/pdf' }));
        const summary = dialog().querySelector('[role="alert"]')!;
        expect(dialog().querySelectorAll('[role="alert"]')).toHaveLength(1);
        expect(document.activeElement).toBe(summary);
        const input = dialog().querySelector('input[type="file"]')!;
        for (const control of [choose(), input]) { expect(control.getAttribute('aria-invalid')).toBe('true'); expect(description(control)).toContain('Choose a non-empty PDF file.'); }
        expect(dialog().querySelector('[role="status"]')?.textContent).toBe('');
        await select(new File(['%PDF-1.7'], 'valid.pdf', { type: 'application/pdf' }));
        expect(dialog().querySelector('[role="alert"]')).toBeNull();
        expect(choose().hasAttribute('aria-invalid')).toBe(false);
        expect(description(choose())).not.toContain('Choose a non-empty');
        expect(dialog().textContent).toContain('Selected; not yet uploaded.');
    });
    it('keeps a multi-file rejection in the form summary rather than announcing it a second time as upload status', async () => {
        await mount();
        const input = dialog().querySelector<HTMLInputElement>('input[type="file"]')!;
        await act(async () => { Object.defineProperty(input, 'files', { configurable: true, value: [new File(['a'], 'a.pdf'), new File(['b'], 'b.pdf')] }); input.dispatchEvent(new Event('change', { bubbles: true })); });
        expect(dialog().querySelectorAll('[role="alert"]')).toHaveLength(1);
        expect(dialog().querySelector('[role="status"]')?.textContent).toBe('');
        expect(description(choose())).toContain('Choose one file at a time.');
    });
    it('preserves independent upload status and locked selection when no form error is supplied', async () => {
        await act(async () => root.render(<FileUploadField label="Submit file" state={{ kind: 'uploading', fileName: 'answer.zip', percent: 40 }} onSelect={vi.fn()} />));
        expect(host.querySelector('[role="status"]')?.textContent).toContain('Uploading answer.zip');
        expect(host.querySelector('button')!.disabled).toBe(true);
        expect(host.querySelector('input')!.disabled).toBe(true);
        expect(host.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('40');
    });
});

it('clears the previous server file rejection only after a valid replacement and still exposes a new refusal', async () => {
    let rejectAgain!: () => void;
    function Owner() {
        const [fields, setFields] = useState({ file: 'Previous server rejection' } as Record<string, string>);
        rejectAgain = () => setFields({ file: 'New server rejection' });
        return <MaterialEditorForm kind="file" locked={false} pending={false} uploading={false} message={null} fields={fields}
            onSubmit={vi.fn()} onCancel={vi.fn()} onCancelUpload={vi.fn()} onDirty={vi.fn()} onFileChange={() => setFields({})} />;
    }
    await act(async () => root.render(<Owner />));
    expect(choose().getAttribute('aria-invalid')).toBe('true');
    await select(new File([''], 'empty.pdf')); expect(description(choose())).toContain('Previous server rejection');
    await select(new File(['pdf'], 'replacement.pdf'));
    expect(choose().getAttribute('aria-invalid')).not.toBe('true'); expect(dialog().textContent).not.toContain('Previous server rejection');
    await act(async () => rejectAgain()); expect(choose().getAttribute('aria-invalid')).toBe('true'); expect(description(choose())).toContain('New server rejection');
});
