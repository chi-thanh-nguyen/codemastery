/**
 * Deterministic presentation layout for a course skill graph: layers by the
 * longest prerequisite chain, ties ordered by skill name (DESIGN.md › S14).
 * This positions nodes only; it implements no adaptive or validation logic and
 * tolerates (does not detect or report) malformed input.
 */
export interface LayoutSkill { id: string; name: string; prerequisiteIds: string[] }
export interface LayoutPosition { x: number; y: number; layer: number; order: number }

/** DESIGN.md › Mastery Map node: 220 × 72 px. */
export const NODE_WIDTH = 220;
export const NODE_HEIGHT = 72;
const COLUMN_GAP = 56;
const ROW_GAP = 28;

export function masteryGraphLayout(skills: readonly LayoutSkill[]): Map<string, LayoutPosition> {
    const byId = new Map(skills.map((skill) => [skill.id, skill]));
    const depth = new Map<string, number>();
    const visiting = new Set<string>();
    const layerOf = (id: string): number => {
        const known = depth.get(id);
        if (known !== undefined) return known;
        if (visiting.has(id)) return 0;
        visiting.add(id);
        const skill = byId.get(id);
        const parents = (skill?.prerequisiteIds ?? []).filter((parent) => byId.has(parent));
        const value = parents.length === 0 ? 0 : Math.max(...parents.map(layerOf)) + 1;
        visiting.delete(id);
        depth.set(id, value);
        return value;
    };
    skills.forEach((skill) => layerOf(skill.id));
    const layers = new Map<number, LayoutSkill[]>();
    skills.forEach((skill) => {
        const layer = depth.get(skill.id) ?? 0;
        layers.set(layer, [...(layers.get(layer) ?? []), skill]);
    });
    const positions = new Map<string, LayoutPosition>();
    [...layers.keys()].sort((a, b) => a - b).forEach((layer) => {
        const ordered = [...layers.get(layer)!].sort((a, b) => a.name.localeCompare(b.name, 'en') || a.id.localeCompare(b.id));
        ordered.forEach((skill, order) => positions.set(skill.id, {
            x: layer * (NODE_WIDTH + COLUMN_GAP), y: order * (NODE_HEIGHT + ROW_GAP), layer, order,
        }));
    });
    return positions;
}

/** Skills in reading order (layer, then position) for keyboard and list order. */
export function orderedSkillIds(positions: Map<string, LayoutPosition>): string[] {
    return [...positions.entries()].sort(([, a], [, b]) => a.layer - b.layer || a.order - b.order).map(([id]) => id);
}

/** Untransformed size of the laid-out graph in canvas pixels. */
export function graphExtent(positions: Map<string, LayoutPosition>): { width: number; height: number } {
    if (positions.size === 0) return { width: 0, height: 0 };
    const values = [...positions.values()];
    const layers = Math.max(...values.map((position) => position.layer)) + 1;
    const rows = Math.max(...values.map((position) => position.order)) + 1;
    return { width: layers * NODE_WIDTH + (layers - 1) * COLUMN_GAP, height: rows * NODE_HEIGHT + (rows - 1) * ROW_GAP };
}

type Point = { x: number; y: number };
interface StrokePart { from: Point; to: Point; control?: Point; offset: number; length: number }
const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
const midpoint = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

/** Subdivision bounds the arc-length error to subpixel precision; geometry is never changed. */
function quadraticLength(a: Point, control: Point, b: Point, depth = 0): number {
    const chord = distance(a, b), polygon = distance(a, control) + distance(control, b);
    if (polygon - chord < .001 || depth === 12) return (chord + polygon) / 2;
    const left = midpoint(a, control), right = midpoint(control, b), center = midpoint(left, right);
    return quadraticLength(a, left, center, depth + 1) + quadraticLength(center, right, b, depth + 1);
}

/** Only the M/L/Q commands emitted by the installed React Flow smoothstep generator. */
function strokeParts(path: string): StrokePart[] {
    const parts: StrokePart[] = [];
    let from: Point = { x: 0, y: 0 }, offset = 0;
    for (const match of path.matchAll(/([MLQ])([^MLQ]*)/g)) {
        const values = match[2].match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi)!.map(Number);
        const to = { x: values.at(-2)!, y: values.at(-1)! };
        if (match[1] !== 'M') {
            const control = match[1] === 'Q' ? { x: values[0], y: values[1] } : undefined;
            const length = control ? quadraticLength(from, control, to) : distance(from, to);
            if (length > 0) parts.push({ from, to, control, length, offset });
            offset += length;
        }
        from = to;
    }
    return parts;
}

// WebKit's measured handles can differ by a few ten-thousandths of a canvas
// pixel. Compare coincidence at subpixel precision without moving any route.
const pointKey = (point: Point) => `${point.x.toFixed(3)},${point.y.toFixed(3)}`;
// Unordered endpoint identity keeps its original, locale-independent code-unit ordering.
const curveKey = (part: StrokePart) => [pointKey(part.from), pointKey(part.to)].sort((a, b) => a < b ? -1 : a > b ? 1 : 0).join(':') + ':' + pointKey(part.control!);

/**
 * A highlighted relationship owns coincident paint. Remove only those portions of
 * an inactive stroke, keeping the original smoothstep route and dash phase. No
 * stacking, mask, port changes or rerouting is involved. Unselected maps are untouched.
 */
export function inactiveEdgeStrokes(path: string, highlightedPaths: readonly string[]): { path: string; offset: number }[] {
    if (!highlightedPaths.length) return [{ path, offset: 0 }];
    const highlighted = highlightedPaths.flatMap(strokeParts), curves = new Set(highlighted.filter(part => part.control).map(curveKey));
    const result: { path: string; offset: number }[] = [];
    let removed = false;
    for (const part of strokeParts(path)) {
        if (part.control) {
            if (curves.has(curveKey(part))) { removed = true; continue; }
            result.push({ path: `M${part.from.x} ${part.from.y}Q${part.control.x} ${part.control.y} ${part.to.x} ${part.to.y}`, offset: part.offset });
            continue;
        }
        const dx = part.to.x - part.from.x, dy = part.to.y - part.from.y, squared = part.length ** 2;
        const project = (point: Point) => ((point.x - part.from.x) * dx + (point.y - part.from.y) * dy) / squared;
        const collinear = (point: Point) => Math.abs((point.x - part.from.x) * dy - (point.y - part.from.y) * dx) / part.length < .001;
        const cuts = highlighted.filter(other => !other.control && collinear(other.from) && collinear(other.to)).map(other => {
            const a = project(other.from), b = project(other.to);
            return { start: Math.max(0, Math.min(a, b)), end: Math.min(1, Math.max(a, b)) };
        }).filter(cut => cut.end > cut.start).sort((a, b) => a.start - b.start);
        const append = (start: number, end: number) => {
            result.push({ path: `M${part.from.x + dx * start} ${part.from.y + dy * start}L${part.from.x + dx * end} ${part.from.y + dy * end}`, offset: part.offset + part.length * start });
        };
        let cursor = 0;
        for (const cut of cuts) { removed = true; if (cut.start > cursor) append(cursor, cut.start); cursor = Math.max(cursor, cut.end); }
        if (cursor < 1) append(cursor, 1);
    }
    return removed ? result : [{ path, offset: 0 }];
}

/** An arrow follows the paint owner of its terminal run, even across different targets. */
export function edgeEndHasInactiveStroke(path: string, strokes: readonly { path: string; offset: number }[]): boolean {
    const end = strokeParts(path).at(-1)?.to;
    if (!end) return false;
    return strokes.some(stroke => {
        const last = strokeParts(stroke.path).at(-1);
        return last !== undefined && last.length > .001 && distance(last.to, end) < .001;
    });
}

/**
 * Initial viewport: fit the whole graph when it stays readable (zoom between
 * `minZoom` and 1); otherwise start at the beginning of the path at `minZoom`
 * so the first skills are legible and the rest is reached by panning or Fit.
 */
export function initialGraphViewport(extent: { width: number; height: number }, canvas: { width: number; height: number },
    { minZoom = 0.85, padding = 32, focus }: { minZoom?: number; padding?: number; focus?: { x: number; y: number } } = {}) {
    if (extent.width === 0 || canvas.width === 0) return { x: padding, y: padding, zoom: 1 };
    const fit = Math.min((canvas.width - padding * 2) / extent.width, (canvas.height - padding * 2) / extent.height, 1);
    let zoom = Math.max(minZoom, fit);
    // A preselected skill (for example the recommendation target) must be fully in view: first zoom out slightly
    // (never below 0.75) so the path still starts at the left edge, otherwise pan to it.
    if (focus && (focus.x + NODE_WIDTH) * zoom > canvas.width - padding * 2) {
        zoom = Math.max(Math.min(zoom, 0.75), (canvas.width - padding * 2) / (focus.x + NODE_WIDTH));
    }
    let x = extent.width * zoom <= canvas.width - padding * 2 ? (canvas.width - extent.width * zoom) / 2 : padding;
    let y = extent.height * zoom <= canvas.height - padding * 2 ? (canvas.height - extent.height * zoom) / 2 : padding;
    if (focus) {
        x = Math.min(x, canvas.width - padding - (focus.x + NODE_WIDTH) * zoom);
        y = Math.min(y, canvas.height - padding - (focus.y + NODE_HEIGHT) * zoom);
    }
    return { x: Math.round(x), y: Math.round(y), zoom: Math.round(zoom * 1000) / 1000 };
}
