import { describe, expect, it } from 'vitest';
import { edgeEndHasInactiveStroke, graphExtent, inactiveEdgeStrokes, initialGraphViewport, masteryGraphLayout, NODE_HEIGHT, NODE_WIDTH, orderedSkillIds } from './masteryGraphLayout';

const skill = (id: string, prerequisiteIds: string[] = [], name = id) => ({ id, name, prerequisiteIds });

describe('mastery graph presentation layout', () => {
    it('layers skills by their longest prerequisite chain and orders ties by name', () => {
        const positions = masteryGraphLayout([skill('loops', ['conditionals']), skill('variables'), skill('conditionals', ['expressions']), skill('expressions', ['variables']), skill('output', ['variables'])]);
        expect(Object.fromEntries([...positions].map(([id, p]) => [id, p.layer]))).toEqual({ variables: 0, expressions: 1, output: 1, conditionals: 2, loops: 3 });
        expect(positions.get('expressions')!.order).toBe(0); expect(positions.get('output')!.order).toBe(1);
        expect(orderedSkillIds(positions)).toEqual(['variables', 'expressions', 'output', 'conditionals', 'loops']);
    });
    it('is deterministic regardless of input order', () => {
        const a = [skill('b', ['a']), skill('a'), skill('c', ['a'])];
        expect(Object.fromEntries(masteryGraphLayout(a))).toEqual(Object.fromEntries(masteryGraphLayout([...a].reverse())));
        expect(orderedSkillIds(masteryGraphLayout(a))).toEqual(orderedSkillIds(masteryGraphLayout([...a].reverse())));
    });
    it('tolerates malformed input (unknown prerequisites and cycles) without validating or throwing', () => {
        const positions = masteryGraphLayout([skill('x', ['y']), skill('y', ['x']), skill('z', ['missing'])]);
        expect(positions.size).toBe(3); expect(positions.get('z')!.layer).toBe(0);
    });
    it('uses the 220 × 72 px node and reports the laid-out extent', () => {
        expect([NODE_WIDTH, NODE_HEIGHT]).toEqual([220, 72]);
        expect(graphExtent(new Map())).toEqual({ width: 0, height: 0 });
        const extent = graphExtent(masteryGraphLayout([skill('a'), skill('b', ['a']), skill('c', ['a'])]));
        expect(extent).toEqual({ width: 2 * 220 + 56, height: 2 * 72 + 28 });
    });
    it('fits a small graph centred at up to 100% and starts a wide graph at the beginning at the readable floor', () => {
        const small = initialGraphViewport({ width: 496, height: 172 }, { width: 900, height: 420 });
        expect(small.zoom).toBe(1); expect(small.x).toBe(202); expect(small.y).toBe(124);
        const medium = initialGraphViewport({ width: 960, height: 272 }, { width: 900, height: 420 });
        expect(medium.zoom).toBeCloseTo(836 / 960, 3); expect(medium.x).toBe(32); // fitted width fills the padded canvas exactly
        const wide = initialGraphViewport({ width: 2000, height: 272 }, { width: 600, height: 420 });
        expect(wide).toEqual({ x: 32, y: Math.round((420 - 272 * 0.85) / 2), zoom: 0.85 });
        expect(initialGraphViewport({ width: 0, height: 0 }, { width: 600, height: 400 })).toEqual({ x: 32, y: 32, zoom: 1 });
        // A preselected node beyond the right edge is pulled into view; one already visible changes nothing.
        const near = initialGraphViewport({ width: 2000, height: 272 }, { width: 908, height: 420 }, { focus: { x: 828, y: 100 } });
        expect(near.x).toBe(32); expect(near.zoom).toBeCloseTo(844 / 1048, 3); // zooms out a little, path still starts at the left
        const far = initialGraphViewport({ width: 2000, height: 272 }, { width: 600, height: 420 }, { focus: { x: 828, y: 100 } });
        expect(far.zoom).toBe(0.75); expect(far.x).toBe(Math.round(600 - 32 - (828 + 220) * 0.75));
        expect(initialGraphViewport({ width: 2000, height: 272 }, { width: 600, height: 420 }, { focus: { x: 0, y: 0 } }).x).toBe(32);
    });
});

describe('coincident prerequisite paint', () => {
    it('assigns a covered arrow to a highlighted through-path with a different target', () => {
        const path = 'M223 36L273 36';
        expect(edgeEndHasInactiveStroke(path, inactiveEdgeStrokes(path, ['M223 36L825 36']))).toBe(false);
        expect(edgeEndHasInactiveStroke(path, inactiveEdgeStrokes(path, ['M248 36L825 36']))).toBe(false);
    });
    it('keeps unique terminal arrows inactive and restores them when selection clears', () => {
        const path = 'M223 36L273 36';
        for (const highlighted of [[], ['M223 36L248 36'], ['M263 26L263 46']])
            expect(edgeEndHasInactiveStroke(path, inactiveEdgeStrokes(path, highlighted))).toBe(true);
    });
    it('preserves the complete original route when nothing is highlighted or overlaps', () => {
        const path = 'M0 0L20 0Q25 0 25 5L25 20';
        expect(inactiveEdgeStrokes(path, [])).toEqual([{ path, offset: 0 }]);
        expect(inactiveEdgeStrokes(path, ['M10 -5L10 5'])).toEqual([{ path, offset: 0 }]);
    });
    it('removes only shared line intervals and retains the original dash phase', () => {
        expect(inactiveEdgeStrokes('M0 0L100 0', ['M20 0L60 0'])).toEqual([
            { path: 'M0 0L20 0', offset: 0 }, { path: 'M60 0L100 0', offset: 60 },
        ]);
    });
    it('tolerates browser handle roundoff without treating separate routes as coincident', () => {
        expect(inactiveEdgeStrokes('M0 0L100 0', ['M20 .00002L60 .00002'])).toEqual([
            { path: 'M0 0L20 0', offset: 0 }, { path: 'M60 0L100 0', offset: 60 },
        ]);
        const path = 'M0 0L100 0';
        expect(inactiveEdgeStrokes(path, ['M20 .01L60 .01'])).toEqual([{ path, offset: 0 }]);
    });
    it('unions intersecting highlighted intervals, including reversed paths', () => {
        expect(inactiveEdgeStrokes('M100 0L0 0', ['M80 0L40 0', 'M20 0L60 0'])).toEqual([
            { path: 'M100 0L80 0', offset: 0 }, { path: 'M20 0L0 0', offset: 80 },
        ]);
    });
    it('deduplicates identical rounded bends without changing another bend', () => {
        expect(inactiveEdgeStrokes('M0 0L20 0Q25 0 25 5L25 20', ['M25 5Q25 0 20 0'])).toHaveLength(2);
        const path = 'M0 0Q0 5 5 5';
        expect(inactiveEdgeStrokes(path, ['M0 0Q5 0 5 5'])).toEqual([{ path, offset: 0 }]);
    });
    it('preserves accumulated dash phase after a rounded bend', () => {
        const pieces = inactiveEdgeStrokes('M0 0L20 0Q25 0 25 5L25 20', ['M25 10L25 15']);
        expect(pieces.at(-1)!.path).toBe('M25 15L25 20');
        expect(pieces.at(-1)!.offset).toBeCloseTo(38.116, 2);
    });
    it('removes a fully coincident stroke regardless of direction', () => {
        expect(inactiveEdgeStrokes('M0 0L20 0Q25 0 25 5', ['M25 5Q25 0 20 0L0 0'])).toEqual([]);
    });
    it('canonicalizes reversed curve endpoints across numeric and lexical ordering', () => {
        expect(inactiveEdgeStrokes('M2 -5Q2 0 10 0', ['M10 0Q2 0 2 -5'])).toEqual([]);
        expect(inactiveEdgeStrokes('M-10 0Q-2 0 -2 5', ['M-2 5Q-2 0 -10 0'])).toEqual([]);
    });
});
