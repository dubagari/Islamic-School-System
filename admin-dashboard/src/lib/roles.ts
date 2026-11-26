export const ADMIN_ROLES = ["admin", "super_admin"] as const;

export function isAdminRole(role?: string | null): boolean {
  return role === "admin" || role === "super_admin";
}
