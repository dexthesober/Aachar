export type UserRole = 'customer' | 'staff' | 'super_admin';

export interface GuardUser {
  id: number;
  email: string;
  role: string;
  emailVerified?: boolean;
}

export function isAdminRole(role: string | undefined | null): boolean {
  return role === 'staff' || role === 'super_admin';
}

export function hasRequiredRole(
  userRole: string | undefined | null,
  allowedRoles: readonly UserRole[]
): boolean {
  if (!userRole) return false;
  return allowedRoles.includes(userRole as UserRole);
}

export function canAccessUserResource(
  resourceOwnerId: number | null | undefined,
  actor: Pick<GuardUser, 'id' | 'role'> | null | undefined
): boolean {
  if (!actor) return false;
  if (isAdminRole(actor.role)) return true;
  if (!resourceOwnerId) return false;
  return resourceOwnerId === actor.id;
}
