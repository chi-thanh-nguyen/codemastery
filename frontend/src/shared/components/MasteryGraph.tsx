import { forwardRef, memo, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { ReactFlow, ReactFlowProvider, Handle, Position, MarkerType, useReactFlow } from '@xyflow/react';
import type { Edge, Node, NodeProps } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { Box, ButtonBase, Typography } from '@mui/material';
import { PresentationIcon } from './PresentationIcon';
import { masteryMeta } from './StatusPill';
import type { MasteryState } from './StatusPill';
import { graphExtent, initialGraphViewport, masteryGraphLayout, orderedSkillIds, NODE_HEIGHT, NODE_WIDTH } from '../utils/masteryGraphLayout';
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
    /** Public illustration: shorter known names use a denser geometry; application defaults stay unchanged. */
    compact?: boolean;
    /** Keep an illustrative graph fitted on resize; production maps preserve the user's viewport by default. */
    fitOnResize?: boolean;
}

type SkillNodeData = { skill: GraphSkill; selected: boolean; updated: boolean; hideStates: boolean; compact: boolean; onSelect: (id: string) => void; prerequisiteCount: number };

const stateTone: Record<MasteryState, { bg: string; fg: string; dashed?: boolean }> = {
    unknown: { bg: roles.bg.raised, fg: roles.text.secondary, dashed: true },
    learning: { bg: tones.sky.tint, fg: roles.accent.link },
    mastered: { bg: tones.mint.tint, fg: roles.tone.mint.strong },
    weak: { bg: tones.butter.tint, fg: roles.tone.butter.strong },
};
const COMPACT_NODE_WIDTH = 176;

const SkillNode = memo(function SkillNode({ data }: NodeProps<Node<SkillNodeData>>) {
    const { skill, selected, updated, hideStates, compact, onSelect, prerequisiteCount } = data;
    const meta = masteryMeta[skill.state], tone = stateTone[skill.state];
    const updateRing = `0 0 0 2px ${skill.state === 'mastered' ? roles.tone.mint.strong : roles.tone.butter.strong}`;
    const selectionRing = `0 0 0 ${updated ? 4 : 2}px ${roles.accent.progress}`;
    const rings = [updated ? updateRing : '', selected ? selectionRing : ''].filter(Boolean).join(', ');
    const name = hideStates ? `${skill.name}, ${prerequisiteCount} ${prerequisiteCount === 1 ? 'prerequisite' : 'prerequisites'}`
        : `${skill.name}, ${meta.label}, ${prerequisiteCount} ${prerequisiteCount === 1 ? 'prerequisite' : 'prerequisites'}${updated ? ', updated' : ''}`;
    return <>
        <Handle type="target" position={Position.Left} isConnectable={false} style={{ opacity: 0, left: 0 }} />
        <ButtonBase onClick={() => onSelect(skill.id)} aria-pressed={selected} aria-label={name} className="nodrag"
            sx={{ pointerEvents: 'auto', position: 'relative', width: compact ? COMPACT_NODE_WIDTH : NODE_WIDTH, height: NODE_HEIGHT, borderRadius: `${radius.lg}px`, bgcolor: roles.bg.raised, justifyContent: 'flex-start', gap: compact ? 1 : 1.5, px: 1.5, textAlign: 'left',
                boxShadow: [rings, selected ? shadow.raised : !updated ? `inset 0 0 0 1px ${roles.line.hairline}` : ''].filter(Boolean).join(', '),
                transition: 'box-shadow 200ms', '@media (prefers-reduced-motion: reduce)': { transition: 'none' }, '&:hover': { boxShadow: [rings, selected ? shadow.raised : shadow.hover].filter(Boolean).join(', ') },
                '&.Mui-focusVisible': { outline: `2px solid ${roles.focus.ring}`, outlineOffset: updated && selected ? 5 : 3 } }}>
            {!hideStates && <Box aria-hidden sx={{ width: compact ? 32 : 40, height: compact ? 32 : 40, borderRadius: '50%', flexShrink: 0, display: 'grid', placeItems: 'center', bgcolor: tone.bg, color: tone.fg,
                border: tone.dashed ? `1.5px dashed ${roles.line.strong}` : 0, '& svg': { fontSize: 20 } }}><PresentationIcon name={meta.icon} /></Box>}
            <Box sx={{ minWidth: 0, flex: 1 }}>
                <Typography component="span" sx={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', fontWeight: 600, fontSize: compact ? '1rem' : '0.9375rem', lineHeight: 1.25, color: roles.text.primary }}>{skill.name}</Typography>
                <Typography component="span" sx={{ display: 'block', fontSize: '0.8125rem', fontWeight: 500, color: roles.text.secondary, mt: .25 }}>
                    {hideStates ? `${prerequisiteCount} ${prerequisiteCount === 1 ? 'prerequisite' : 'prerequisites'}` : updated ? `${meta.label} · Updated` : meta.label}
                </Typography>
            </Box>
        </ButtonBase>
        <Handle type="source" position={Position.Right} isConnectable={false} style={{ opacity: 0, right: 0 }} />
    </>;
});
const nodeTypes = { skill: SkillNode };

const Canvas = forwardRef<MasteryGraphHandle, MasteryGraphProps>(function Canvas({ skills, selectedId, onSelect, updatedIds = [], label, height, zoom = 0.85, hideStates = false, compact = false, fitOnResize = false }, ref) {
    const flow = useReactFlow();
    useImperativeHandle(ref, () => ({ zoomIn: () => void flow.zoomIn({ duration: 200 }), zoomOut: () => void flow.zoomOut({ duration: 200 }), fit: () => void flow.fitView({ padding: 0.12, duration: 200 }) }), [flow]);
    const select = useCallback((id: string) => onSelect(id === selectedId ? null : id), [onSelect, selectedId]);
    const nodeWidth = compact ? COMPACT_NODE_WIDTH : NODE_WIDTH;
    const { nodes, edges, rows, extent: layoutExtent, positions: layoutPositions } = useMemo(() => {
        const positions = masteryGraphLayout(skills, compact ? { nodeWidth, columnGap: 32, rowGap: 16 } : undefined);
        const rows = Math.max(1, ...[...positions.values()].map((position) => position.order + 1));
        const order = orderedSkillIds(positions);
        const byId = new Map(skills.map((skill) => [skill.id, skill]));
        const nodes: Node<SkillNodeData>[] = order.map((id) => {
            const skill = byId.get(id)!, position = positions.get(id)!;
            return { id, type: 'skill', position: { x: position.x, y: position.y }, draggable: false, selectable: false, focusable: false,
                // Read-only React Flow wrappers default to pointer-events:none; the custom button is interactive.
                style: { pointerEvents: 'all' },
                data: { skill, selected: id === selectedId, updated: updatedIds.includes(id), hideStates, compact, onSelect: select, prerequisiteCount: skill.prerequisiteIds.filter((p) => byId.has(p)).length } };
        });
        const edges: Edge[] = skills.flatMap((skill) => skill.prerequisiteIds.filter((p) => byId.has(p)).map((prerequisite) => {
            const active = selectedId !== null && (prerequisite === selectedId || skill.id === selectedId);
            return { id: `${prerequisite}->${skill.id}`, source: prerequisite, target: skill.id, type: 'smoothstep', focusable: false, selectable: false,
                style: { stroke: active ? roles.accent.progress : roles.line.strong, strokeWidth: 2, strokeDasharray: active ? undefined : pathLine.dasharray },
                markerEnd: { type: MarkerType.ArrowClosed, color: active ? roles.accent.link : roles.line.strong, width: 16, height: 16 } };
        }));
        return { nodes, edges, rows, extent: graphExtent(positions, nodeWidth), positions };
    }, [skills, selectedId, updatedIds, hideStates, select, compact, nodeWidth]);
    const extent = layoutExtent;
    const autoHeight = Math.min(560, Math.max(280, Math.round(rows * (NODE_HEIGHT + 28) * zoom + 96)));
    // Fit once the canvas has a measured width; later resizes and the rail controls never fight the user's pan and zoom.
    const container = useRef<HTMLDivElement>(null), placed = useRef(false), lastSize = useRef({ width: 0, height: 0 }), [ready, setReady] = useState(false);
    useEffect(() => {
        const element = container.current;
        if (!element || placed.current && !fitOnResize) return;
        const place = () => {
            const { width, height: canvasHeight } = element.getBoundingClientRect();
            if (width === 0 || placed.current && (!fitOnResize || width === lastSize.current.width && canvasHeight === lastSize.current.height)) return;
            placed.current = true;
            lastSize.current = { width, height: canvasHeight };
            const focus = selectedId ? layoutPositions.get(selectedId) : undefined;
            void flow.setViewport(initialGraphViewport(extent, { width, height: canvasHeight }, { minZoom: zoom, focus, nodeWidth, padding: compact ? 16 : 32 }));
            setReady(true);
        };
        place();
        if (placed.current && !fitOnResize || typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(place);
        observer.observe(element);
        return () => observer.disconnect();
    }, [flow, extent, zoom, selectedId, layoutPositions, compact, nodeWidth, fitOnResize]);
    return <Box ref={container} role="group" aria-label={label} data-ready={ready || undefined} sx={{ height: height ?? autoHeight, bgcolor: roles.bg.surface, borderRadius: `${radius.lg}px`, overflow: 'hidden', position: 'relative',
        '& .react-flow__node': { cursor: 'default' }, '& .react-flow__attribution': { display: 'none' } }}
        onKeyDown={(event) => { if (event.key === 'Escape' && selectedId) { event.stopPropagation(); onSelect(null); } }}>
        <ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} defaultViewport={{ x: 32, y: 32, zoom }} minZoom={0.4} maxZoom={1.6}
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
