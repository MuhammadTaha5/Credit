import { Link } from "react-router-dom";
import { ArrowLeft, Layers } from "lucide-react";
import { RoleBadge } from "../components/RoleBadge";
import { useAuth } from "../context/auth-context";

interface ModulePlaceholderPageProps {
  title: string;
  description: string;
}

export function ModulePlaceholderPage({
  title,
  description,
}: ModulePlaceholderPageProps) {
  const { user } = useAuth();

  return (
    <div className="module-placeholder">
      <div className="module-placeholder-card">
        <div className="module-placeholder-icon">
          <Layers size={24} />
        </div>

        <div className="module-placeholder-header">
          <h1>{title}</h1>
          {user && <RoleBadge role={user.role} />}
        </div>

        <p>{description}</p>

        {user && (
          <div className="module-placeholder-meta">
            Signed in as <strong>{user.full_name}</strong> (@{user.username})
          </div>
        )}

        <Link to="/dashboard" className="back-dashboard-link">
          <ArrowLeft size={16} />
          <span>Back to Dashboard</span>
        </Link>
      </div>
    </div>
  );
}
