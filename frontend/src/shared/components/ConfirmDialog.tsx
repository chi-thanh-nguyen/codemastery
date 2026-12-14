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
    const [phase, setPhase] = useState<{ closingSheet: HTMLElement | null } | 'waiting' | null>(null);
    // Stop before MUI's passive cleanup restores the old Edit button during
    // sheet removal. Resume after that cleanup while the bank reloads.
    useLayoutEffect(() => {
        if (phase && phase !== 'waiting') return watchForInterruption(() => setPhase(null), phase.closingSheet);
    }, [phase]);
    useEffect(() => {
        if (phase !== 'waiting') return;
        if (pending) return watchForInterruption(() => setPhase(null));
        setPhase(null);
        const element = target?.current;
        if (element?.isConnected && document.activeElement === document.body
            && !element.closest('[aria-hidden="true"], [inert], :disabled')) element.focus();
    }, [phase, pending, target]);
    return {
        begin: (closingSheet: HTMLElement | null = null) => setPhase({ closingSheet }),
        onExited: () => setPhase(current => current ? 'waiting' : null),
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
    return <Dialog open={open} onClose={cancelDisabled ? undefined : onCancel} maxWidth="xs" fullWidth fullScreen={sheet} aria-labelledby={`${id}-title`} aria-describedby={`${id}-message`}
        slotProps={{ transition: { onExited }, paper: { sx: sheet ? { borderRadius: 0, display: 'flex', flexDirection: 'column' } : { maxWidth: 560 }, onFocus: (event: FocusEvent<HTMLDivElement>) => {
            // Let MUI record the original trigger before advancing surface focus.
            if (event.target === event.currentTarget) queueMicrotask(focusInitialAction);
        } } }}>
        <DialogTitle id={`${id}-title`} sx={{ overflowWrap: 'anywhere' }}>{title}</DialogTitle>
        <DialogContent sx={sheet ? { flex: '1 1 auto' } : undefined}><DialogContentText id={`${id}-message`}>{message}</DialogContentText>{children}</DialogContent>
        <DialogActions sx={sheet ? { flexDirection: 'column', alignItems: 'stretch', gap: 1.5, '& > :not(style) ~ :not(style)': { ml: 0 }, '& .MuiButton-root': { width: '100%' } } : undefined}>
            <Button ref={isDestructive ? initialAction : undefined} onClick={onCancel} disabled={cancelDisabled} variant="outlined" autoFocus={isDestructive}>{cancelLabel}</Button>
            <Button ref={!isDestructive ? initialAction : undefined} onClick={onConfirm} variant="contained" color={isDestructive ? 'error' : 'ink'} autoFocus={!isDestructive}
                disabled={busy} aria-busy={busy || undefined}>{confirmLabel}</Button>
        </DialogActions>
    </Dialog>;
}
