// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve as resolvePath } from 'node:path';
import { bindAuthSession } from '../../../shared/api/httpClient';
import { createLessonDiscussionPost, isDiscussionText, listLessonDiscussion, reportDiscussionPost, reportLesson } from './discussionApi';
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const lesson = id(1), question = id(2), reply = id(3), author = id(4);
const base = { id: question, authorId: author, authorDisplayName: null, authorRole: null, mine: true, content: '  Code\n<script>text</script>  ', createdAt: '2026-11-29T00:00:00.123456Z' };
const thread = { ...base, replies: [{ ...base, id: reply, parentPostId: question }] };
const post = { ...base, lessonId: lesson, parentPostId: null };
const receipt = { id: id(5), status: 'open', createdAt: base.createdAt };
const page = (content: unknown[] = [thread], extra = {}) => ({ content, page: 0, size: 20, totalElements: content.length, totalPages: content.length ? 1 : 0, ...extra });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
let fetcher: ReturnType<typeof vi.fn>, unbind: () => void, generation: number, invalidate: ReturnType<typeof vi.fn<(generation: number) => void>>;
beforeEach(() => {
    generation = 1; invalidate = vi.fn(); fetcher = vi.fn(); vi.stubGlobal('fetch', fetcher); vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8080');
    unbind = bindAuthSession({ capture: () => ({ generation, accessToken: 'synthetic', expiresAt: performance.now() + 60000 }), isCurrent: n => n === generation, invalidate });
});
afterEach(() => { unbind(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
describe('CT30 strict runtime contracts', () => {
    it('uses exactly four authenticated operations and preserves text verbatim', async () => {
        fetcher.mockResolvedValueOnce(json(page())).mockResolvedValueOnce(json(post, 201)).mockResolvedValueOnce(json(receipt, 201)).mockResolvedValueOnce(json(receipt, 201));
        expect((await listLessonDiscussion(lesson)).content).toEqual([thread]);
        expect(await createLessonDiscussionPost(lesson, { content: base.content })).toEqual(post);
        await reportLesson(lesson, { reason: base.content }); await reportDiscussionPost(lesson, reply, { reason: base.content });
        expect(fetcher.mock.calls.map(([url, init]) => [new URL(url).pathname + new URL(url).search, init.method])).toEqual([
            [`/api/lessons/${lesson}/discussion?page=0&size=20`, 'GET'], [`/api/lessons/${lesson}/discussion`, 'POST'],
            [`/api/lessons/${lesson}/reports`, 'POST'], [`/api/lessons/${lesson}/discussion/${reply}/reports`, 'POST'],
        ]);
        expect(JSON.parse(fetcher.mock.calls[1][1].body)).toEqual({ content: base.content });
        for (const [, init] of fetcher.mock.calls) { expect(init.headers.get('Authorization')).toBe('Bearer synthetic'); expect(init.credentials).toBe('omit'); expect(init.cache).toBe('no-store'); }
        expect(JSON.parse(fetcher.mock.calls[2][1].body)).toEqual({ reason: base.content });
    });
    it.each(['2026-02-29T00:00:00Z', '2026-04-31T00:00:00Z', '2026-11-29', 'now', '2026-11-29T24:00:00Z', '2026-11-29T00:00:00+24:00', null])('rejects invalid instant %s on all receipts/posts', async createdAt => {
        fetcher.mockResolvedValueOnce(json(page([{ ...thread, createdAt }]))).mockResolvedValueOnce(json({ ...post, createdAt }, 201)).mockResolvedValueOnce(json({ ...receipt, createdAt }, 201));
        await expect(listLessonDiscussion(lesson)).rejects.toMatchObject({ kind: 'protocol' });
        await expect(createLessonDiscussionPost(lesson, { content: base.content })).rejects.toMatchObject({ kind: 'protocol' });
        await expect(reportLesson(lesson, { reason: 'reason' })).rejects.toMatchObject({ kind: 'protocol' });
    });
    it.each([page([thread], { page: 1 }), page([thread], { size: 10 }), page([thread], { totalPages: 4 }), page([thread], { totalElements: 20 }), page([thread, thread]), { ...page(), extra: true }, page([{ ...thread, hidden: false }]), page([{ ...thread, replies: [{ ...thread.replies[0], parentPostId: id(88) }] }]), page([{ ...thread, replies: [thread.replies[0], thread.replies[0]] }]), page([{ ...thread, authorRole: 'Owner' }]), page([{ ...thread, content: ' \n' }])])('rejects malformed page/closed DTO/parent/duplicate invariants', async body => {
        fetcher.mockResolvedValueOnce(json(body)); await expect(listLessonDiscussion(lesson)).rejects.toMatchObject({ kind: 'protocol' });
    });
    it('honors microsecond order and exact timestamp/UUID tie breaks', async () => {
        const older = { ...thread, id: id(6), createdAt: '2026-11-29T00:00:00.123455Z', replies: [] };
        fetcher.mockResolvedValueOnce(json(page([older, thread]))); await expect(listLessonDiscussion(lesson)).rejects.toMatchObject({ kind: 'protocol' });
        fetcher.mockResolvedValueOnce(json(page([thread, older]))); expect((await listLessonDiscussion(lesson)).content).toHaveLength(2);
        const second = { ...thread.replies[0], id: id(8), createdAt: '2026-11-29T00:00:00.123457Z' };
        fetcher.mockResolvedValueOnce(json(page([{ ...thread, replies: [second, thread.replies[0]] }]))); await expect(listLessonDiscussion(lesson)).rejects.toMatchObject({ kind: 'protocol' });
    });
    it('accepts nullable identities/roles, all approved roles and empty out-of-range pages', async () => {
        for (const authorRole of [null, 'Learner', 'Instructor', 'Administrator']) {
            fetcher.mockResolvedValueOnce(json(page([{ ...thread, authorRole }]))); expect((await listLessonDiscussion(lesson)).content[0].authorRole).toBe(authorRole);
        }
        fetcher.mockResolvedValueOnce(json(page([], { page: 5, totalElements: 1, totalPages: 1 })));
        expect((await listLessonDiscussion(lesson, 5)).content).toEqual([]);
    });
    it.each([{ lessonId: id(77) }, { parentPostId: question }, { content: 'trimmed' }, { mine: false }, { id: 'bad' }, { extra: true }])('rejects an unbound create response', async extra => {
        fetcher.mockResolvedValueOnce(json({ ...post, ...extra }, 201)); await expect(createLessonDiscussionPost(lesson, { content: base.content })).rejects.toMatchObject({ kind: 'protocol' });
    });
    it('binds reply identity and rejects self-parenting', async () => {
        fetcher.mockResolvedValueOnce(json({ ...post, parentPostId: id(7) }, 201)).mockResolvedValueOnce(json({ ...post, parentPostId: question }, 201))
            .mockResolvedValueOnce(json({ ...post, id: reply, parentPostId: question }, 201));
        await expect(createLessonDiscussionPost(lesson, { content: base.content, parentPostId: question })).rejects.toMatchObject({ kind: 'protocol' });
        await expect(createLessonDiscussionPost(lesson, { content: base.content, parentPostId: question })).rejects.toMatchObject({ kind: 'protocol' });
        expect((await createLessonDiscussionPost(lesson, { content: base.content, parentPostId: question })).id).toBe(reply);
    });
    it.each(['', ' \n', '\0', '\ud800'])('rejects invalid text before sending %s', async content => {
        await expect(createLessonDiscussionPost(lesson, { content })).rejects.toMatchObject({ kind: 'validation' });
        await expect(reportLesson(lesson, { reason: content })).rejects.toMatchObject({ kind: 'validation' }); expect(fetcher).not.toHaveBeenCalled();
    });
    it('does not invent length limits and refuses malformed IDs/pagination before fetch', async () => {
        const content = 'x'.repeat(50000); fetcher.mockResolvedValueOnce(json({ ...post, content }, 201));
        await createLessonDiscussionPost(lesson, { content }); expect(JSON.parse(fetcher.mock.calls[0][1].body).content).toHaveLength(50000);
        await expect(listLessonDiscussion('../foreign')).rejects.toMatchObject({ kind: 'validation' });
        await expect(listLessonDiscussion(lesson, -1)).rejects.toMatchObject({ kind: 'validation' });
        await expect(listLessonDiscussion(lesson, 0, 101)).rejects.toMatchObject({ kind: 'validation' });
        await expect(createLessonDiscussionPost(lesson, { content, parentPostId: '' })).rejects.toMatchObject({ kind: 'validation' });
        await expect(reportDiscussionPost(lesson, 'bad', { reason: content })).rejects.toMatchObject({ kind: 'validation' }); expect(fetcher).toHaveBeenCalledTimes(1);
    });
    it.each([400, 401, 403, 404, 415, 500])('preserves real status %s without retry', async status => {
        fetcher.mockResolvedValueOnce(new Response('', { status })); await expect(reportLesson(lesson, { reason: 'reason' })).rejects.toMatchObject({ status });
        expect(fetcher).toHaveBeenCalledTimes(1); expect(invalidate).toHaveBeenCalledTimes(status === 401 ? 1 : 0);
    });
    it('requires exact success, receipt status and current ownership', async () => {
        fetcher.mockResolvedValueOnce(json(receipt, 200)).mockResolvedValueOnce(json({ ...receipt, status: 'resolved' }, 201));
        await expect(reportLesson(lesson, { reason: 'reason' })).rejects.toMatchObject({ kind: 'protocol' });
        await expect(reportLesson(lesson, { reason: 'reason' })).rejects.toMatchObject({ kind: 'protocol' });
        fetcher.mockImplementationOnce(async () => { generation++; return json(page()); }); await expect(listLessonDiscussion(lesson)).rejects.toMatchObject({ kind: 'cancelled' });
        await expect(reportLesson(lesson, { reason: 'reason' }, { isCurrent: () => false })).rejects.toMatchObject({ kind: 'cancelled' }); expect(fetcher).toHaveBeenCalledTimes(3);
    });
});

it.each(['\uFEFF', '  \uFEFF\n', 'Astral \u{1F642}\nverbatim  '])('preserves producer-valid text %j in reads and all writes', async content => {
    fetcher.mockResolvedValueOnce(json(page([{ ...thread, content }])))
        .mockResolvedValueOnce(json({ ...post, content }, 201)).mockResolvedValueOnce(json(receipt, 201)).mockResolvedValueOnce(json(receipt, 201));
    expect((await listLessonDiscussion(lesson)).content[0].content).toBe(content);
    expect((await createLessonDiscussionPost(lesson, { content })).content).toBe(content);
    await reportLesson(lesson, { reason: content }); await reportDiscussionPost(lesson, reply, { reason: content });
    expect(JSON.parse(fetcher.mock.calls[1][1].body).content).toBe(content);
    expect(JSON.parse(fetcher.mock.calls[2][1].body).reason).toBe(content);
    expect(JSON.parse(fetcher.mock.calls[3][1].body).reason).toBe(content);
});
it.each(['\u0085', '\u001C\u001D\u001E\u001F', '\u00A0\u2007\u202F'])('rejects producer-blank text %j in reads and writes', async content => {
    await expect(createLessonDiscussionPost(lesson, { content })).rejects.toMatchObject({ kind: 'validation' });
    await expect(reportLesson(lesson, { reason: content })).rejects.toMatchObject({ kind: 'validation' });
    await expect(reportDiscussionPost(lesson, reply, { reason: content })).rejects.toMatchObject({ kind: 'validation' });
    expect(fetcher).not.toHaveBeenCalled();
    fetcher.mockResolvedValueOnce(json(page([{ ...thread, content }])));
    await expect(listLessonDiscussion(lesson)).rejects.toMatchObject({ kind: 'protocol' });
});

describe('CT30 machine-readable discussion content contract (FE13-IR-04)', () => {
    // This file is JSON-form YAML; resolve the actual operation references rather
    // than testing a copied pattern. This tests string keywords, not server-only
    // PostgreSQL representability, authorization or the complete DTO validator.
    const spec = JSON.parse(readFileSync(resolvePath(process.cwd(), '../docs/api/openapi.yaml'), 'utf8'));
    const resolve = (schema: any): any => schema.$ref
        ? schema.$ref.slice(2).split('/').reduce((node: any, key: string) => node[key], spec)
        : schema;
    const operation = spec.paths['/api/lessons/{lessonId}/discussion'];
    const request = resolve(operation.post.requestBody.content['application/json'].schema);
    const created = resolve(operation.post.responses['201'].content['application/json'].schema);
    const listed = resolve(operation.get.responses['200'].content['application/json'].schema);
    const questionSchema = resolve(listed.properties.content.items);
    const replySchema = resolve(questionSchema.properties.replies.items);
    const schemas = [request, created, questionSchema, replySchema];
    const admits = (schema: any, value: string) => schema.type === 'string'
        && [...value].length >= schema.minLength && new RegExp(schema.pattern).test(value);
    const cases: [string, boolean][] = [
        ['', false], [' \t\r\n', false], ['\uFEFF', true], ['\u0085', false],
        ...[0x1C, 0x1D, 0x1E, 0x1F, 0xA0, 0x1680, 0x2000, 0x2007, 0x200A, 0x2028, 0x2029, 0x202F, 0x205F, 0x3000]
            .map(cp => [String.fromCodePoint(cp), false] as [string, boolean]),
        ['\u{1F642}', true], ['\u{10FFFF}', true], [' \n\u0085text\u001C\n ', true],
        ['\n\uFEFF\n', true], ['x'.repeat(50000), true],
    ];
    it('keeps all four closed schemas reachable from the request, 201 and nested GET response', () => {
        expect(schemas).toEqual(['B7DiscussionPostWrite', 'B7DiscussionPost', 'B7DiscussionThread', 'B7DiscussionReply']
            .map(name => spec.components.schemas[name]));
        for (const schema of schemas) {
            expect(schema.type).toBe('object'); expect(schema.additionalProperties).toBe(false);
            expect(schema.required).toContain('content');
            expect(schema.properties.content.type).toBe('string');
            expect(schema.properties.content.minLength).toBe(1);
            expect(schema.properties.content).not.toHaveProperty('maxLength');
        }
    });
    it.each(cases.map(([value, expected]) => ({ value, expected, label: value.length > 80 ? '50000 characters' : JSON.stringify(value) })))
    ('validates $label as $expected on all four actual schema fields', ({ value, expected }) => {
        for (const schema of schemas) expect(admits(schema.properties.content, value)).toBe(expected);
        expect(isDiscussionText(value)).toBe(expected);
    });
    it('distinguishes nonblank schema validation from server representability', () => {
        for (const value of ['\0', 'x\0', '\uD800', '\uDC00', '\uD800x', '\uD800\uDC00\uDFFF']) {
            for (const schema of schemas) expect(admits(schema.properties.content, value)).toBe(true);
            expect(isDiscussionText(value)).toBe(false);
        }
        for (const value of ['\uD800\uDC00', '\uDBFF\uDFFF', 'x\uD83D\uDE42y']) expect(isDiscussionText(value)).toBe(true);
        expect(isDiscussionText(null)).toBe(false);
    });
});
