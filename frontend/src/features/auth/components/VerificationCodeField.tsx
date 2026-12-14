import { useState } from 'react';
import type { Ref } from 'react';
import { Box, FormControl, FormHelperText, InputLabel, InputBase } from '@mui/material';
import { focusRing, radius, roles } from '../../../app/theme/theme';

/** Six visual positions, one native text input: paste, AutoFill, selection and caret remain browser-owned. */
export function VerificationCodeField({ value, onChange, inputRef, error, readOnly }: {
    value: string; onChange: (code: string) => void; inputRef: Ref<HTMLInputElement>; error: boolean; readOnly: boolean;
}) {
    const [focused, setFocused] = useState(false), [selection, setSelection] = useState({ start: 0, end: 0 });
    const trackSelection = (target: EventTarget) => {
        if (target instanceof HTMLInputElement) {
            target.scrollLeft = 0;
            setSelection({ start: target.selectionStart ?? 0, end: target.selectionEnd ?? 0 });
        }
    };
    return <FormControl fullWidth required error={error}>
        <InputLabel htmlFor="register-code">Verification code</InputLabel>
        <Box data-verification-code sx={{ position: 'relative', containerType: 'inline-size' }}>
            <Box aria-hidden="true" sx={{ position: 'relative', zIndex: 1, bgcolor: roles.bg.surface, display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 1, pointerEvents: 'none' }}>
                {Array.from({ length: 6 }, (_, index) => {
                    const selected = focused && selection.start <= index && selection.end > index;
                    const active = focused && Math.min(selection.start, 5) === index;
                    const caret = active && !readOnly && selection.start === selection.end;
                    return <Box key={index} sx={{ height: 56, minHeight: '2em', fontSize: '1.5rem', fontVariantNumeric: 'tabular-nums', borderRadius: `${radius.sm}px`,
                        position: 'relative', display: 'grid', placeItems: 'center', bgcolor: roles.bg.field,
                        border: `1.5px solid ${error ? roles.tone.rose.strong : roles.line.strong}`, boxSizing: 'border-box',
                        ...(active && { ...focusRing, '@media (forced-colors: active)': { outlineColor: 'Highlight' } }) }}>
                        <Box component="span" data-verification-digit sx={{ borderRadius: `${radius.xs}px`, bgcolor: selected ? roles.selection.background : undefined,
                            color: selected ? roles.selection.text : roles.text.primary,
                            '@media (forced-colors: active)': selected ? { bgcolor: 'Highlight', color: 'HighlightText', forcedColorAdjust: 'none' } : {} }}>{value[index] ?? '\u00a0'}</Box>
                        {caret && <Box component="span" data-verification-caret sx={{ position: 'absolute', height: '1.1em', width: '2px', bgcolor: roles.accent.caret,
                            left: value[index] ? `calc(50% ${selection.start > index ? '+' : '-'} .5ch)` : '50%',
                            '@media (forced-colors: active)': { bgcolor: 'CanvasText', forcedColorAdjust: 'none' } }} />}
                    </Box>;
                })}
            </Box>
            <InputBase id="register-code" name="code" value={value} inputRef={inputRef} readOnly={readOnly}
                autoComplete="one-time-code" onChange={event => { trackSelection(event.target); onChange(event.target.value.replace(/[^0-9]/g, '').slice(0, 6)); }}
                onSelect={event => trackSelection(event.target)} onKeyUp={event => trackSelection(event.target)}
                onPointerDown={event => { if (event.target instanceof HTMLInputElement) event.target.scrollLeft = 0; }}
                onPointerUp={event => trackSelection(event.target)} onFocus={event => { setFocused(true); trackSelection(event.target); }} onBlur={() => setFocused(false)}
                inputProps={{ inputMode: 'numeric', pattern: '[0-9]{6}', maxLength: 6, required: true,
                    // Native tracking includes a trailing letter-space. Keep its invisible scroll origin aligned
                    // with the visible slots; selection/caret coordinates still come from this one native input.
                    onScroll: event => { event.currentTarget.scrollLeft = 0; },
                    'aria-invalid': error || undefined, 'aria-describedby': `register-code-help${error ? ' register-feedback' : ''}` }}
                sx={{ position: 'absolute', inset: 0, width: '100%', fontSize: '1.5rem', fontVariantNumeric: 'tabular-nums',
                    '& input': { boxSizing: 'border-box', height: '100%', p: 0, borderRadius: 0, fontSize: '1.5rem',
                        color: 'transparent', WebkitTextFillColor: 'transparent', caretColor: 'transparent',
                        '&::selection': { backgroundColor: 'transparent', color: 'transparent' },
                        // Match native pointer selection to the visual slots. The visible caret/selection reflect
                        // the browser's range, avoiding trailing tracking clipping the last digit on End/AutoFill.
                        letterSpacing: 'calc((100cqi + 8px) / 6 - 1ch)', paddingLeft: 'calc(((100cqi + 8px) / 6 - 8px - 1ch) / 2)',
                        '&:focus': { outline: 'none' } } }} />
        </Box>
        <FormHelperText id="register-code-help" sx={{ mx: 0, mt: 1 }}>Codes expire 10 minutes after issue or at the 30-minute registration cutoff. A newly issued code replaces the previous code; resending doesn't extend the cutoff.</FormHelperText>
    </FormControl>;
}
