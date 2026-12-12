import type { UserRole } from "../types/auth";

interface RoleBadgeProps {
  role: UserRole;
  className?: string;
}

const ROLE_LABELS: Record<UserRole, string> = {
  superadmin: "SUPERADMIN",
  admin: "ADMIN",
  user: "USER",
};

export function RoleBadge({ role, className = "" }: RoleBadgeProps) {
  return (
    <span className={`role-badge role-badge--${role} ${className}`.trim()}>
      {ROLE_LABELS[role]}
    </span>
  );
}
