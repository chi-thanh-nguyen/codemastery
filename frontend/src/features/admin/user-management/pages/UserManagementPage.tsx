import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Alert, Box, Button, Drawer, FormControl, FormControlLabel, IconButton, InputLabel, MenuItem, Radio, RadioGroup, Select, Typography, useMediaQuery, useTheme } from '@mui/material';
import { useDebounce } from '../../../../shared/hooks/useDebounce';
import { Page } from '../../../../layouts/DashboardLayout';
import { PageHeader, SearchPill } from '../../../../shared/components/PageHeader';
import { TableToolbar } from '../../../../shared/components/DataTable';
import { SegmentedControl } from '../../../../shared/components/ViewRail';
import { ConfirmDialog } from '../../../../shared/components/ConfirmDialog';
import { UserTable } from '../components/UserTable';
import type { Role, UserRowView } from '../types/userManagementTypes';
import type { AdminUser } from '../types/userManagementTypes';
import { useUserManagement } from '../hooks/useUserManagement';
import type { RoleFilter } from '../hooks/useUserManagement';
import { useAuth } from '../../../auth/hooks/useAuth';
import { ErrorView, SystemStateView } from '../../../../shared/components/StatusViews';
import { PresentationIcon } from '../../../../shared/components/PresentationIcon';
import { FactList } from '../../../../shared/components/Tile';
import { roles, radius, shadow } from '../../../../app/theme/theme';

const PAGE = 8;
/** Live filter delay so the table and count settle after typing pauses. Presentation only. */
export const USER_SEARCH_DELAY_MS = 300;
const roleConsequences = (role: Role) => `They get ${role} permissions from their next request. If they're signed in now, their menus change after they reload CodeMastery or sign in again. Until then, pages for their previous role show an access message.`;
const lockConsequences = "They won't be able to sign in or use protected features while locked. Their signed-in sessions end at their next request.";
const unlockConsequences = "They can sign in again. Sessions that ended when the account was locked don't resume.";

/** Production FE20; route owner remounts this screen when its session generation changes. */
export function ProductionUserManagementPage() {
    const users = useUserManagement(), auth = useAuth();
    const [draft, setDraft] = useState(''), [nextRole, setNextRole] = useState<Role>('Learner');
    const settled = useDebounce(draft, USER_SEARCH_DELAY_MS), search = users.search;
    const searchHost = useRef<HTMLDivElement>(null);
    const roleFilterId = useId();
    useEffect(() => { search(settled); }, [settled, search]);
    const choice = users.target;
    const clear = () => { setDraft(''); users.clearFilters(); };
    const row = (user: AdminUser): UserRowView => ({ id: user.userId, displayName: user.displayName, email: user.email, role: user.role, status: user.accountStatus });
    const recoverFocus = () => requestAnimationFrame(() => {
        if (document.activeElement === document.body && searchHost.current?.isConnected) searchHost.current.querySelector('input')?.focus();
    });
    if (users.denied) return <Page><SystemStateView icon="lock" title="You don't have access to this page" message="Your account no longer has permission to manage users. Reload CodeMastery or sign in again to update your menus." /></Page>;
    const data = users.data;
    return <Page>
        <PageHeader title="Users" subtitle="Find accounts, change roles, and lock or unlock access. Roles never inherit each other's rights."
            actions={<Button variant="outlined" disabled={users.busy} onClick={users.reload}>Refresh users</Button>} />
        {users.notice && <Alert severity={users.notice.severity} role={users.notice.severity === 'error' ? 'alert' : 'status'} sx={{ mb: 3 }}>
            {users.notice.message}
            {users.unknown && <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 1 }}>
                <Button variant="outlined" onClick={users.reload}>Refresh users</Button>
                <Button variant="outlined" disabled={!users.canAcknowledge} onClick={users.acknowledge}>I've reviewed current users</Button>
            </Box>}
        </Alert>}
        <TableToolbar count={data ? `${data.totalElements} ${data.totalElements === 1 ? 'user' : 'users'}` : undefined}>
            <Box component="form" role="search" aria-label="User search" onSubmit={event => { event.preventDefault(); search(draft); }} sx={{ display: 'flex', flex: '1 1 280px', alignItems: 'center', gap: 1.5, minWidth: 0 }}>
                <Box ref={searchHost} sx={{ flex: '1 1 240px', minWidth: 0, maxWidth: 360 }}><SearchPill label="Search users" value={draft} onChange={setDraft} onClear={() => { setDraft(''); search(''); }} /></Box>
                <Button type="submit" variant="outlined">Search</Button>
            </Box>
            <FormControl sx={{ display: { xs: 'flex', sm: 'none' }, width: '100%' }}>
                <InputLabel id={roleFilterId}>Role</InputLabel>
                <Select labelId={roleFilterId} label="Role" value={users.criteria.role} onChange={event => users.roleFilter(event.target.value as RoleFilter)}>
                    <MenuItem value="all">All roles</MenuItem><MenuItem value="Learner">Learners</MenuItem><MenuItem value="Instructor">Instructors</MenuItem><MenuItem value="Administrator">Administrators</MenuItem>
                </Select>
            </FormControl>
            <Box sx={{ display: { xs: 'none', sm: 'contents' } }}><SegmentedControl label="Role" value={users.criteria.role} onChange={users.roleFilter} options={[{ value: 'all', label: 'All' }, { value: 'Learner', label: 'Learners' }, { value: 'Instructor', label: 'Instructors' }, { value: 'Administrator', label: 'Administrators' }]} /></Box>
            <SegmentedControl label="Account status" value={users.criteria.accountStatus} onChange={users.statusFilter} options={[{ value: 'all', label: 'All' }, { value: 'active', label: 'Active' }, { value: 'locked', label: 'Locked' }]} />
            {(draft || users.criteria.role !== 'all' || users.criteria.accountStatus !== 'all') && <Button variant="text" onClick={clear}>Clear filters</Button>}
        </TableToolbar>
        {users.error ? <Box role="alert"><ErrorView title="Users could not be loaded" message={users.error.kind === 'protocol' ? 'The user response could not be verified. Try again.' : users.error.kind === 'validation' || users.error.status === 400 ? 'Check your search and filters, then try again.' : 'Check your connection and try again. Only refreshed users can be managed.'} onRetry={users.reload} /></Box>
            : <UserTable rows={data?.content.map(row) ?? []} page={data?.page ?? users.criteria.page} pageSize={data?.size ?? 20} total={data?.totalElements ?? 0} onPage={users.setPage}
                showEmail currentUserId={auth.user?.id} busy={users.busy || users.unknown} loading={users.loading}
                emptyAction={<Button variant="outlined" onClick={clear}>Clear filters</Button>}
                onDetail={user => users.openDetail(user.id)} onChangeRole={user => { setNextRole(user.role); users.select(user.id, 'role'); }} onToggleLock={user => users.select(user.id, 'status')} />}
        <ConfirmDialog open={!!choice} title={choice?.action === 'role' ? `Change role for ${choice.user.displayName}?` : `${choice?.user.accountStatus === 'active' ? 'Lock' : 'Unlock'} ${choice?.user.displayName ?? ''}'s account?`}
            message={choice?.action === 'role' ? roleConsequences(nextRole) : choice?.user.accountStatus === 'active' ? lockConsequences : unlockConsequences}
            confirmLabel={choice?.action === 'role' ? 'Change role' : choice?.user.accountStatus === 'active' ? 'Lock account' : 'Unlock account'}
            isDestructive={choice?.action === 'status' && choice.user.accountStatus === 'active'} busy={users.busy} cancelDisabled={users.busy}
            onCancel={users.cancel} onConfirm={() => void users.confirm(nextRole)} onExited={recoverFocus}>
            {choice?.action === 'role' && <RadioGroup aria-label="New role" value={nextRole} onChange={event => setNextRole(event.target.value as Role)} sx={{ mt: 2 }}>
                {(['Learner', 'Instructor', 'Administrator'] as Role[]).map(role => <FormControlLabel key={role} value={role} control={<Radio disabled={users.busy} />} label={role} />)}
            </RadioGroup>}
            {users.busy && <Typography role="status" sx={{ mt: 2 }}>Saving change…</Typography>}
        </ConfirmDialog>
        <UserDetail user={users.detail} onClose={users.closeDetail} onExited={recoverFocus} />
    </Page>;
}

/** Read-only decoded directory record. No new detail route, endpoint or inferred account fields. */
function UserDetail({ user, onClose, onExited }: { user: AdminUser | null; onClose: () => void; onExited: () => void }) {
    const full = useMediaQuery(useTheme().breakpoints.down('md')), titleId = useId();
    return <Drawer anchor="right" open={!!user} onClose={onClose} slotProps={{ transition: { onExited }, paper: {
        role: 'dialog', 'aria-modal': true, 'aria-labelledby': titleId,
        sx: { width: full ? '100%' : 480, maxWidth: '100%', p: 3, boxSizing: 'border-box', bgcolor: roles.bg.raised, color: roles.text.primary,
            boxShadow: `${shadow.overlay}, inset 0 0 0 1px ${roles.line.floating}`, borderRadius: full ? 0 : `${radius.lg}px 0 0 ${radius.lg}px`, overflowWrap: 'anywhere' },
    } as object }}>
        {user && <>
            <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 2, mb: 3 }}>
                <Typography id={titleId} component="h2" variant="h3">User details</Typography>
                <IconButton aria-label="Close user details" onClick={onClose}><PresentationIcon name="close" /></IconButton>
            </Box>
            <FactList items={[{ label: 'Display name', value: user.displayName }, { label: 'Email', value: user.email }, { label: 'Role', value: user.role }, { label: 'Status', value: user.accountStatus === 'active' ? 'Active' : 'Locked' }, { label: 'User ID', value: user.userId }]} />
        </>}
    </Drawer>;
}

export interface UserManagementPageProps { users: UserRowView[]; onRoleChange: (userId: string, role: Role) => void; onLockChange: (userId: string, locked: boolean) => void; showEmail: boolean; notice?: ReactNode }

/** S24 Users: search, change role, lock/unlock. Each action is audited by the backend (US-15). */
export function UserManagementPage({ users, onRoleChange, onLockChange, showEmail, notice }: UserManagementPageProps) {
    const [query, setQuery] = useState(''), [role, setRole] = useState<'all' | Role>('all'), [page, setPage] = useState(0);
    const [roleTarget, setRoleTarget] = useState<UserRowView | null>(null), [nextRole, setNextRole] = useState<Role>('Learner'), [lockTarget, setLockTarget] = useState<UserRowView | null>(null);
    const settled = useDebounce(query, USER_SEARCH_DELAY_MS);
    const filtered = users.filter((user) => (role === 'all' || user.role === role) && `${user.displayName} ${user.email ?? ''}`.toLowerCase().includes(settled.trim().toLowerCase()));
    const clearFilters = () => { setQuery(''); setRole('all'); setPage(0); };
    return <Page>
        <PageHeader title="Users" subtitle="Find accounts, change roles, and lock or unlock access. Roles never inherit each other's rights." />
        {notice}
        <TableToolbar count={`${filtered.length} ${filtered.length === 1 ? 'user' : 'users'}`}>
            <Box sx={{ flex: '1 1 240px', maxWidth: 360 }}><SearchPill label="Search users" value={query} onChange={(value) => { setQuery(value); setPage(0); }} onClear={() => { setQuery(''); setPage(0); }} /></Box>
            <SegmentedControl label="Role" value={role} onChange={(value) => { setRole(value); setPage(0); }} options={[{ value: 'all', label: 'All' }, { value: 'Learner', label: 'Learners' }, { value: 'Instructor', label: 'Instructors' }, { value: 'Administrator', label: 'Administrators' }]} />
        </TableToolbar>
        <UserTable rows={filtered.slice(page * PAGE, page * PAGE + PAGE)} page={page} pageSize={PAGE} total={filtered.length} onPage={setPage} showEmail={showEmail}
            emptyAction={settled || role !== 'all' ? <Button variant="outlined" onClick={clearFilters}>Clear filters</Button> : undefined}
            onChangeRole={(user) => { setRoleTarget(user); setNextRole(user.role); }} onToggleLock={setLockTarget} />
        <ConfirmDialog open={!!roleTarget} title={`Change role for ${roleTarget?.displayName ?? ''}?`} message={roleConsequences(nextRole)}
            confirmLabel="Change role" onCancel={() => setRoleTarget(null)} onConfirm={() => { if (roleTarget) onRoleChange(roleTarget.id, nextRole); setRoleTarget(null); }}>
            <RadioGroup aria-label="New role" value={nextRole} onChange={(event) => setNextRole(event.target.value as Role)} sx={{ mt: 2 }}>
                {(['Learner', 'Instructor', 'Administrator'] as Role[]).map((item) => <FormControlLabel key={item} value={item} control={<Radio />} label={item} />)}
            </RadioGroup>
        </ConfirmDialog>
        <ConfirmDialog open={!!lockTarget} isDestructive={lockTarget?.status === 'active'}
            title={lockTarget?.status === 'active' ? `Lock ${lockTarget?.displayName}'s account?` : `Unlock ${lockTarget?.displayName ?? ''}'s account?`}
            message={lockTarget?.status === 'active' ? lockConsequences : unlockConsequences}
            confirmLabel={lockTarget?.status === 'active' ? 'Lock account' : 'Unlock account'} onCancel={() => setLockTarget(null)}
            onConfirm={() => { if (lockTarget) onLockChange(lockTarget.id, lockTarget.status === 'active'); setLockTarget(null); }} />
    </Page>;
}
