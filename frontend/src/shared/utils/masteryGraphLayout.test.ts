import { describe, expect, it } from 'vitest';
import { graphExtent, initialGraphViewport, masteryGraphLayout, masteryGraphRoutes, NODE_HEIGHT, NODE_WIDTH, orderedSkillIds } from './masteryGraphLayout';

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

describe('mastery prerequisite routing', () => {
    const graph = [skill('a'), skill('b', ['a']), skill('c', ['a']), skill('d', ['a', 'b', 'c']), skill('e', ['b', 'd'])];
    it('keeps every authoritative relationship and leaves node coordinates untouched', () => {
        const positions = masteryGraphLayout(graph), before = [...positions].map(([id, p]) => [id, { ...p }]);
        const { routes } = masteryGraphRoutes(graph, positions);
        expect(routes.map(route => route.id).sort()).toEqual(['a->b', 'a->c', 'a->d', 'b->d', 'b->e', 'c->d', 'd->e']);
        expect([...positions]).toEqual(before);
        expect(routes.every(route => route.path.startsWith(`M ${positions.get(route.source)!.x + NODE_WIDTH} ${positions.get(route.source)!.y + route.sourceOffset}`))).toBe(true);
    });
    it('gives fan-out and fan-in edges distinct ports and stable geometry across input reordering', () => {
        const routing = masteryGraphRoutes(graph, masteryGraphLayout(graph));
        for (const node of graph) {
            const sources = routing.routes.filter(route => route.source === node.id).map(route => route.sourceOffset);
            const targets = routing.routes.filter(route => route.target === node.id).map(route => route.targetOffset);
            expect(new Set(sources).size).toBe(sources.length); expect(new Set(targets).size).toBe(targets.length);
            expect([...sources, ...targets].every(offset => offset >= NODE_HEIGHT / 3 && offset <= NODE_HEIGHT * 2 / 3)).toBe(true);
        }
        const reversed = graph.slice().reverse().map(node => ({ ...node, prerequisiteIds: node.prerequisiteIds.slice().reverse() }));
        expect(masteryGraphRoutes(reversed, masteryGraphLayout(reversed))).toEqual(routing);
    });
    it('routes transitive and skip-layer edges below nodes in separate lanes and includes them in Fit bounds', () => {
        const positions = masteryGraphLayout(graph), { routes, extent } = masteryGraphRoutes(graph, positions);
        const skipped = routes.filter(route => positions.get(route.target)!.layer > positions.get(route.source)!.layer + 1);
        expect(skipped.map(route => route.id)).toEqual(['a->d', 'b->e']);
        const lanes = skipped.map(route => Number(/ L [-\d.]+ ([-\d.]+)/.exec(route.path)![1]));
        expect(new Set(lanes).size).toBe(lanes.length);
        expect(lanes.every(y => y > graphExtent(positions).height && y <= extent.height)).toBe(true);
        expect(masteryGraphRoutes([], new Map())).toEqual({ routes: [], extent: { width: 0, height: 0 } });
    });
});
