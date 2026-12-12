import { Link } from "react-router-dom";
import {
  BarChart3,
  ShieldCheck,
  UserCog,
  Users,
  UsersRound,
  Zap,
} from "lucide-react";
import { RoleBadge } from "../components/RoleBadge";
import { useAuth } from "../context/auth-context";
import type { UserRole } from "../types/auth";

const ROLE_SUMMARY: Record<
  UserRole,
  { title: string; description: string }
> = {
  superadmin: {
    title: "Super Admin Access",
    description:
      "Full system control across customers, bulk entries, financial reports, and user management.",
  },
  admin: {
    title: "Administrator Access",
    description:
      "Manage daily customer credit ledgers, bulk entries, reports, and team operations.",
  },
  user: {
    title: "Standard User Access",
    description:
      "View customer records, record entries, and manage your own account settings.",
  },
};

const QUICK_MODULES = [
  {
    to: "/customers",
    title: "Customers",
    description: "Browse customer profiles, credit limits, and running balances.",
    icon: Users,
  },
  {
    to: "/bulk-entry",
    title: "Bulk Entry",
    description: "Record multiple credit entries or payments in one streamlined flow.",
    icon: Zap,
    highlight: true,
  },
  {
    to: "/reports",
    title: "Reports",
    description: "Review ledger summaries, due dates, and collection statements.",
    icon: BarChart3,
  },
  {
    to: "/users",
    title: "Users",
    description: "View staff accounts, roles, and active workspace permissions.",
    icon: UsersRound,
    allowedRoles: ["superadmin", "admin"] as UserRole[],
  },
  {
    to: "/account",
    title: "My Account",
    description: "Inspect your profile details and active session credentials.",
    icon: UserCog,
  },
];

export function DashboardPage() {
  const { user } = useAuth();

  if (!user) {
    return null;
  }

  const roleDetails = ROLE_SUMMARY[user.role];
  const visibleModules = QUICK_MODULES.filter(
    (item) => !item.allowedRoles || item.allowedRoles.includes(user.role)
  );

  return (
    <div className="dashboard-page">
      <section className="dashboard-hero">
        <div className="dashboard-hero-content">
          <div className="dashboard-eyebrow">
            <ShieldCheck size={15} />
            <span>Authenticated Session Active</span>
          </div>

          <div className="dashboard-title-row">
            <h1>Welcome back, {user.full_name}</h1>
            <RoleBadge role={user.role} />
          </div>

          <p className="dashboard-subtitle">{roleDetails.description}</p>
        </div>

        <div className="session-card">
          <div className="session-card-row">
            <span className="session-label">Signed in as</span>
            <span className="session-value">{user.full_name}</span>
          </div>
          <div className="session-card-row">
            <span className="session-label">Username</span>
            <span className="session-value">@{user.username}</span>
          </div>
          <div className="session-card-row">
            <span className="session-label">Role</span>
            <span className="session-value">{roleDetails.title}</span>
          </div>
          <div className="session-card-row">
            <span className="session-label">User ID</span>
            <span className="session-value">#{user.id}</span>
          </div>
        </div>
      </section>

      <section className="dashboard-section">
        <div className="dashboard-section-header">
          <h2>Workspace Modules</h2>
          <p>Quick access to your Khadija's credit and ledger tools</p>
        </div>

        <div className="module-grid">
          {visibleModules.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`module-card ${item.highlight ? "module-card--highlight" : ""}`}
              >
                <div className="module-card-icon">
                  <Icon size={20} />
                </div>
                <h3>{item.title}</h3>
                <p>{item.description}</p>
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
