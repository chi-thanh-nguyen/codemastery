import { useState } from 'react';
import { Alert, Button } from '@mui/material';
import { Link } from 'react-router';
import { AuthLayout } from '../../../layouts/AuthLayout';
import { RegisterForm } from '../components/RegisterForm';

/** Learner self-registration; no auto-login (ADR002 CT01.core). Nothing is passed to the sign-in page. */
export function RegisterPage() {
    const [registered, setRegistered] = useState(false);
    const [verificationEmail, setVerificationEmail] = useState<string | null>(null);
    return <AuthLayout title={registered ? 'Account created' : verificationEmail ? 'Verify your email' : 'Create account'}
        subtitle={registered ? 'Your Learner account is ready.' : verificationEmail ? 'Complete your Learner account registration.' : 'Start learning with CodeMastery. Accounts you create here are Learner accounts.'}>
        {registered ? <>
            <Alert severity="success" role="status" sx={{ mb: 3 }}>Account created. Sign in to continue.</Alert>
            <Button variant="contained" fullWidth component={Link} to="/login">Sign in</Button>
        </> : <RegisterForm onSuccess={() => setRegistered(true)} onVerificationChange={setVerificationEmail} />}
    </AuthLayout>;
}
