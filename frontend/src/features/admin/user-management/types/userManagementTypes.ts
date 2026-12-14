/*
 * Presentation view models for user administration (S24). NOT API contracts: the production wire shapes are declared separately below.
 * Roles never inherit each other's rights; the backend enforces every change.
 */
export type Role = 'Learner' | 'Instructor' | 'Administrator';
export interface UserRowView { id: string; displayName: string; email?: string; role: Role; status: 'active' | 'locked' }

/** CT12.rest (IN11): credential-free wire contracts; no presentation aliases. */
export interface AdminUser {
  userId: string;
  email: string;
  displayName: string;
  role: Role;
  accountStatus: 'active' | 'locked';
}
export interface AdminUserPage {
  content: AdminUser[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}
export interface AdminUserChange { user: AdminUser; changed: boolean }
export interface AdminRoleWrite { role: Role }
export interface AdminAccountStatusWrite { accountStatus: AdminUser['accountStatus'] }
export interface AdminUserSearch {
  query?: string;
  role?: Role;
  accountStatus?: AdminUser['accountStatus'];
  page?: number;
  size?: number;
}
