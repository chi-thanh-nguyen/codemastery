import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { FocusEvent, ReactNode, RefObject } from 'react';
import { Dialog, DialogTitle, DialogContent, DialogContentText, DialogActions, Button, useMediaQuery, useTheme } from '@mui/material';

function watchForInterruption(cancel: () => void, sheet: HTMLElement | null = null) {
    const controller = new AbortController();
    const { signal } = controller;
    const capture = { signal, capture: true };
    document.addEventListener('pointerdown', cancel, capture);
    document.addEventListener('keydown', event => {
        if (!event.repeat && !['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) cancel();
    }, capture);
    // A nested dialog can return focus to its enclosing sheet while the
    // trigger is disabled. Only that sheet's own focus trap is expected.
    document.addEventListener('focusin', event => {
        if (event.target !== sheet) cancel();
    }, capture);
    window.addEventListener('blur', cancel, { signal });
    window.addEventListener('pagehide', cancel, { signal });
    window.addEventListener('popstate', cancel, { signal });
    return () => controller.abort();
}

// A confirmed write can disable or replace the trigger during MUI's normal
// focus restoration. Wait for both the exit and the write, in either order.
export function useConfirmationFocus(target: RefObject<HTMLElement | null> | null, pending: boolean) {
    const [phase, setPhase] = useState<{ sheet: HTMLElement | null; exited: boolean } | null>(null);
    // Stop before MUI's passive cleanup restores the old Edit button during
    // sheet removal. Resume after that cleanup while the bank reloads.
    useLayoutEffect(() => {
        if (phase && !phase.exited) return watchForInterruption(() => setPhase(null), phase.sheet);
    }, [phase]);
    useEffect(() => {
        if (!phase?.exited) return;
        if (pending) return watchForInterruption(() => setPhase(null), phase.sheet);
        setPhase(null);
        const element = target?.current, active = document.activeElement;
        // A refused delete leaves the sheet open. Its trap may own focus in place of the trigger.
        if (!element?.isConnected || element.closest('[aria-hidden="true"], [inert], :disabled')) return;
        if (active === document.body || (active === phase.sheet && phase.sheet?.contains(element))) element.focus();
    }, [phase, pending, target]);
    // Bind both the dialog transition and the bank's async completion to the operation that started them.
    const exitFor = (operation: typeof phase) => () => setPhase(current =>
        current && current === operation && !current.exited ? { ...current, exited: true } : current);
    return {
        begin(sheet: HTMLElement | null = null) {
            const operation = { sheet, exited: false };
            setPhase(operation);
            return exitFor(operation);
        },
        onExited: exitFor(phase),
    };
}

export interface ConfirmDialogProps {
    open: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    isDestructive?: boolean;
    busy?: boolean;
    /** An admitted, non-cancellable write may lock dismissal until it settles. */
    cancelDisabled?: boolean;
    /** Optional focus recovery after a removed row action can no longer receive focus. */
    onExited?: () => void;
    /** Extra content below the message (for example a short form). */
    children?: ReactNode;
    onConfirm: () => void;
    onCancel: () => void;
}
/**
 * Confirmation dialog; destructive confirmations focus Cancel first. The confirm label repeats the action verb.
 * Below 600 px it becomes a full-screen sheet with full-width actions (DESIGN.md › Dialog).
 */
export function ConfirmDialog({ open, title, message, confirmLabel = 'Confirm', cancelLabel = 'Cancel', isDestructive = false, busy = false, cancelDisabled = false, onExited, children, onConfirm, onCancel }: ConfirmDialogProps) {
    const id = useId();
    const sheet = useMediaQuery(useTheme().breakpoints.down('sm'));
    const initialAction = useRef<HTMLButtonElement>(null);
    const focusInitialAction = () => {
        const action = initialAction.current;
        // Strict Mode can leave MUI's dialog surface focused after mount. Only
        // advance that default focus; preserve any action the user already chose.
        if (action?.closest('[role="dialog"]') === action?.ownerDocument.activeElement) action?.focus();
    };
    // MUI keeps the dialog mounted during exit, even if the write has already settled.
    const canCancel = open && !cancelDisabled;
    return <Dialog open={open} onClose={canCancel ? onCancel : undefined} maxWidth="xs" fullWidth fullScreen={sheet} aria-labelledby={`${id}-title`} aria-describedby={`${id}-message`}
        slotProps={{ transition: { onExited }, paper: { sx: sheet ? { borderRadius: 0, display: 'flex', flexDirection: 'column' } : { maxWidth: 560 }, onFocus: (event: FocusEvent<HTMLDivElement>) => {
            // Let MUI record the original trigger before advancing surface focus.
            if (event.target === event.currentTarget) queueMicrotask(focusInitialAction);
        } } }}>
        <DialogTitle id={`${id}-title`} sx={{ overflowWrap: 'anywhere' }}>{title}</DialogTitle>
        <DialogContent sx={sheet ? { flex: '1 1 auto' } : undefined}><DialogContentText id={`${id}-message`}>{message}</DialogContentText>{children}</DialogContent>
        <DialogActions sx={sheet ? { flexDirection: 'column', alignItems: 'stretch', gap: 1.5, '& > :not(style) ~ :not(style)': { ml: 0 }, '& .MuiButton-root': { width: '100%' } } : undefined}>
            <Button ref={isDestructive ? initialAction : undefined} onClick={onCancel} disabled={!canCancel} variant="outlined" autoFocus={isDestructive}>{cancelLabel}</Button>
            <Button ref={!isDestructive ? initialAction : undefined} onClick={onConfirm} variant="contained" color={isDestructive ? 'error' : 'ink'} autoFocus={!isDestructive}
                disabled={!open || busy} aria-busy={busy || undefined}>{confirmLabel}</Button>
        </DialogActions>
    </Dialog>;
}
