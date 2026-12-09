import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { ReactFlow, ReactFlowProvider, Handle, Position, MarkerType, BaseEdge, useReactFlow, useUpdateNodeInternals } from '@xyflow/react';
import type { Edge, EdgeProps, Node, NodeProps } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Box, ButtonBase, Typography } from '@mui/material';
import { PresentationIcon } from './PresentationIcon';
import { masteryMeta } from './StatusPill';
import type { MasteryState } from './StatusPill';
import { initialGraphViewport, masteryGraphLayout, masteryGraphRoutes, orderedSkillIds, NODE_HEIGHT, NODE_WIDTH } from '../utils/masteryGraphLayout';
import type { PrerequisiteRoute } from '../utils/masteryGraphLayout';
import { pathLine, radius, shadow, tones, roles } from '../../app/theme/theme';

export interface GraphSkill { id: string; name: string; state: MasteryState; prerequisiteIds: string[] }

export interface MasteryGraphHandle { zoomIn: () => void; zoomOut: () => void; fit: () => void }
export interface MasteryGraphProps {
    skills: GraphSkill[];
    selectedId: string | null;
    onSelect: (id: string | null) => void;
    /** Skills whose state changed since the previous read in this session ("Updated" ring and tag, D8-14). */
    updatedIds?: string[];
    label: string;
    /** Canvas height; defaults to the graph's own height at the reading zoom (capped). */
    height?: number | string;
    /** Smallest initial zoom. The map fits when it stays readable; otherwise it starts at the beginning of the path. */
    zoom?: number;
    /** Edit mode (Instructor graph editor): same canvas, no learner state. */
    hideStates?: boolean;
}

type SkillNodeData = { skill: GraphSkill; selected: boolean; updated: boolean; hideStates: boolean; onSelect: (id: string) => void; prerequisiteCount: number; incoming: PrerequisiteRoute[]; outgoing: PrerequisiteRoute[] };

const stateTone: Record<MasteryState, { bg: string; fg: string; dashed?: boolean }> = {
    unknown: { bg: roles.bg.raised, fg: roles.text.secondary, dashed: true },
    learning: { bg: tones.sky.tint, fg: roles.accent.link },
    mastered: { bg: tones.mint.tint, fg: roles.tone.mint.strong },
    weak: { bg: tones.butter.tint, fg: roles.tone.butter.strong },
};

const SkillNode = memo(function SkillNode({ id, data }: NodeProps<Node<SkillNodeData>>) {
    const { skill, selected, updated, hideStates, onSelect, prerequisiteCount } = data;
    const updateNodeInternals = useUpdateNodeInternals();
    const ports = [...data.incoming.map(route => `in:${route.id}:${route.targetOffset}`), ...data.outgoing.map(route => `out:${route.id}:${route.sourceOffset}`)].join('|');
    useEffect(() => { updateNodeInternals(id); }, [id, ports, updateNodeInternals]);
    const meta = masteryMeta[skill.state], tone = stateTone[skill.state];
    const updateRing = `0 0 0 2px ${skill.state === 'mastered' ? roles.tone.mint.strong : roles.tone.butter.strong}`;
    const selectionRing = `0 0 0 ${updated ? 4 : 2}px ${roles.accent.progress}`;
    const rings = [updated ? updateRing : '', selected ? selectionRing : ''].filter(Boolean).join(', ');
    const name = hideStates ? `${skill.name}, ${prerequisiteCount} ${prerequisiteCount === 1 ? 'prerequisite' : 'prerequisites'}`
        : `${skill.name}, ${meta.label}, ${prerequisiteCount} ${prerequisiteCount === 1 ? 'prerequisite' : 'prerequisites'}${updated ? ', updated' : ''}`;
    return <>
        {data.incoming.map(route => <Handle key={route.id} id={route.id} type="target" position={Position.Left} isConnectable={false} style={{ opacity: 0, left: 0, top: route.targetOffset, transform: 'translateY(-50%)' }} />)}
        <ButtonBase onClick={() => onSelect(skill.id)} aria-pressed={selected} aria-label={name} className="nodrag"
            sx={{ pointerEvents: 'auto', position: 'relative', width: NODE_WIDTH, height: NODE_HEIGHT, borderRadius: `${radius.lg}px`, bgcolor: roles.bg.raised, justifyContent: 'flex-start', gap: 1.5, px: 1.5, textAlign: 'left',
                boxShadow: [rings, selected ? shadow.raised : !updated ? `inset 0 0 0 1px ${roles.line.hairline}` : ''].filter(Boolean).join(', '),
                transition: 'box-shadow 200ms', '@media (prefers-reduced-motion: reduce)': { transition: 'none' }, '&:hover': { boxShadow: [rings, selected ? shadow.raised : shadow.hover].filter(Boolean).join(', ') },
                '&.Mui-focusVisible': { outline: `2px solid ${roles.focus.ring}`, outlineOffset: updated && selected ? 5 : 3 } }}>
            {!hideStates && <Box aria-hidden sx={{ width: 40, height: 40, borderRadius: '50%', flexShrink: 0, display: 'grid', placeItems: 'center', bgcolor: tone.bg, color: tone.fg,
                border: tone.dashed ? `1.5px dashed ${roles.line.strong}` : 0, '& svg': { fontSize: 20 } }}><PresentationIcon name={meta.icon} /></Box>}
            <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography component="span" sx={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', fontWeight: 600, fontSize: '0.9375rem', lineHeight: 1.25, color: roles.text.primary }}>{skill.name}</Typography>
                <Typography component="span" sx={{ display: 'block', fontSize: '0.8125rem', fontWeight: 500, color: roles.text.secondary, mt: .25 }}>
                    {hideStates ? `${prerequisiteCount} ${prerequisiteCount === 1 ? 'prerequisite' : 'prerequisites'}` : updated ? `${meta.label} · Updated` : meta.label}
                </Typography>
            </Box>
        </ButtonBase>
        {data.outgoing.map(route => <Handle key={route.id} id={route.id} type="source" position={Position.Right} isConnectable={false} style={{ opacity: 0, right: 0, top: route.sourceOffset, transform: 'translateY(-50%)' }} />)}
    </>;
});
const nodeTypes = { skill: SkillNode };
type PrerequisiteEdge = Edge<{ path: string }, 'prerequisite'>;
function PrerequisiteEdgePath({ id, data, style, markerEnd }: EdgeProps<PrerequisiteEdge>) {
    return <BaseEdge id={id} path={data!.path} style={style} markerEnd={markerEnd} />;
}
const edgeTypes = { prerequisite: PrerequisiteEdgePath };

const Canvas = forwardRef<MasteryGraphHandle, MasteryGraphProps>(function Canvas({ skills, selectedId, onSelect, updatedIds = [], label, height, zoom = 0.85, hideStates = false }, ref) {
    const flow = useReactFlow();
    const select = useCallback((id: string) => onSelect(id === selectedId ? null : id), [onSelect, selectedId]);
    const { nodes, edges, rows, extent: layoutExtent, positions: layoutPositions } = useMemo(() => {
        const positions = masteryGraphLayout(skills);
        const routing = masteryGraphRoutes(skills, positions);
        const rows = Math.max(1, ...[...positions.values()].map((position) => position.order + 1));
        const order = orderedSkillIds(positions);
        const byId = new Map(skills.map((skill) => [skill.id, skill]));
        const incoming = new Map(order.map(id => [id, [] as PrerequisiteRoute[]])), outgoing = new Map(order.map(id => [id, [] as PrerequisiteRoute[]]));
        for (const route of routing.routes) { incoming.get(route.target)!.push(route); outgoing.get(route.source)!.push(route); }
        const nodes: Node<SkillNodeData>[] = order.map((id) => {
            const skill = byId.get(id)!, position = positions.get(id)!;
            return { id, type: 'skill', position: { x: position.x, y: position.y }, draggable: false, selectable: false, focusable: false,
                // This fixed-size renderer has known dimensions; controlled updates retain measured handles and never blink.
                measured: { width: NODE_WIDTH, height: NODE_HEIGHT },
                // Read-only React Flow wrappers default to pointer-events:none; the custom button is interactive.
                style: { pointerEvents: 'all' },
                data: { skill, selected: id === selectedId, updated: updatedIds.includes(id), hideStates, onSelect: select, prerequisiteCount: skill.prerequisiteIds.filter((p) => byId.has(p)).length,
                    incoming: incoming.get(id)!, outgoing: outgoing.get(id)! } };
        });
        const edges: PrerequisiteEdge[] = routing.routes.map(route => {
            const active = selectedId !== null && (route.source === selectedId || route.target === selectedId);
            return { id: route.id, source: route.source, target: route.target, sourceHandle: route.id, targetHandle: route.id, type: 'prerequisite', data: { path: route.path }, focusable: false, selectable: false,
                style: { stroke: active ? roles.accent.progress : roles.line.strong, strokeWidth: 2, strokeDasharray: active ? undefined : pathLine.dasharray },
                markerEnd: { type: MarkerType.ArrowClosed, color: active ? roles.accent.link : roles.line.strong, width: 16, height: 16 } };
        });
        return { nodes, edges, rows, extent: routing.extent, positions };
    }, [skills, selectedId, updatedIds, hideStates, select]);
    const extent = layoutExtent;
    useImperativeHandle(ref, () => ({ zoomIn: () => void flow.zoomIn({ duration: 200 }), zoomOut: () => void flow.zoomOut({ duration: 200 }),
        fit: () => void flow.fitBounds({ x: 0, y: 0, ...extent }, { padding: 0.12, duration: 200 }) }), [flow, extent]);
    const autoHeight = Math.min(560, Math.max(280, Math.round(rows * (NODE_HEIGHT + 28) * zoom + 96)));
    // Fit once the canvas has a measured width; later resizes and the rail controls never fight the user's pan and zoom.
    const container = useRef<HTMLDivElement>(null), placed = useRef(false), [ready, setReady] = useState(false);
    useEffect(() => {
        const element = container.current;
        if (!element || placed.current) return;
        const place = () => {
            const { width, height: canvasHeight } = element.getBoundingClientRect();
            if (width === 0 || placed.current) return;
            placed.current = true;
            const focus = selectedId ? layoutPositions.get(selectedId) : undefined;
            void flow.setViewport(initialGraphViewport(extent, { width, height: canvasHeight }, { minZoom: zoom, focus }));
            setReady(true);
        };
        place();
        if (placed.current || typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(place);
        observer.observe(element);
        return () => observer.disconnect();
    }, [flow, extent, zoom, selectedId, layoutPositions]);
    return <Box ref={container} role="group" aria-label={label} data-ready={ready || undefined} sx={{ height: height ?? autoHeight, bgcolor: roles.bg.surface, borderRadius: `${radius.lg}px`, overflow: 'hidden', position: 'relative',
        '& .react-flow__node': { cursor: 'default' }, '& .react-flow__attribution': { display: 'none' } }}
        onKeyDown={(event) => { if (event.key === 'Escape' && selectedId) { event.stopPropagation(); onSelect(null); } }}>
        <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes} defaultViewport={{ x: 32, y: 32, zoom }} minZoom={0.4} maxZoom={1.6}
            nodesDraggable={false} nodesConnectable={false} elementsSelectable={false} nodesFocusable={false} edgesFocusable={false}
            zoomOnScroll={false} panOnScroll={false} preventScrolling={false} zoomOnDoubleClick={false}
            onPaneClick={() => onSelect(null)} proOptions={{ hideAttribution: true }} />
    </Box>;
});

/**
 * Read-only course skill graph (React Flow), shared by the Learner map and Instructor insights
 * (STRUCT-MASTERY-MAP-2026-11-08-r1); data comes through props only. Nodes carry no recommendation
 * marker: a recommendation names a Lesson, which can relate to several skills or none (D12-4).
 * Always paired with the list view and legend.
 */
export const MasteryGraph = forwardRef<MasteryGraphHandle, MasteryGraphProps>(function MasteryGraph(props, ref) {
    return <ReactFlowProvider><Canvas ref={ref} {...props} /></ReactFlowProvider>;
});
