import { IconButton, InputAdornment, TextField } from '@mui/material';
import type { TextFieldProps } from '@mui/material';
import { PresentationIcon } from '../../../shared/components/PresentationIcon';

type Props = Omit<TextFieldProps, 'type' | 'slotProps' | 'multiline' | 'select'> & {
    visible: boolean;
    onToggle: () => void;
    describedBy?: string;
    readOnly?: boolean;
};

/** Keep the native password-manager decoration inside the input, beside a separate 44px toggle. */
export function PasswordField({ visible, onToggle, describedBy, readOnly, sx, ...props }: Props) {
    return <TextField {...props} type={visible ? 'text' : 'password'}
        sx={[{ '& .MuiOutlinedInput-root': { paddingRight: '6px' },
            '& .MuiOutlinedInput-input': { paddingRight: '4px', minWidth: 0 } }, ...(Array.isArray(sx) ? sx : sx ? [sx] : [])]}
        slotProps={{ htmlInput: { readOnly, ...(describedBy ? { 'aria-describedby': describedBy } : {}) }, input: { endAdornment:
            <InputAdornment position="end" sx={{ ml: 0 }}>
                <IconButton aria-label={visible ? 'Hide password' : 'Show password'} aria-pressed={visible}
                    onMouseDown={event => event.preventDefault()} onClick={onToggle}
                    sx={{ width: 44, height: 44, m: 0, '&::after': { content: 'none' } }}>
                    <PresentationIcon name={visible ? 'eye-off' : 'eye'} sx={{ fontSize: 20 }} />
                </IconButton>
            </InputAdornment> } }} />;
}
