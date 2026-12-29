import { Outlet } from "react-router-dom";
import { Navbar } from "./Navbar";

export function DashboardLayout() {
  return (
    <Navbar>
      <main className="dashboard-main">
        <div className="dashboard-container">
          <Outlet />
        </div>
      </main>
    </Navbar>
  );
}
