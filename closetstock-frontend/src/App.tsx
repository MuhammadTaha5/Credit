import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { DashboardLayout } from "./components/DashboardLayout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { PublicOnlyRoute } from "./components/PublicOnlyRoute";
import { AuthProvider } from "./context/AuthContext";
import { ThemeProvider } from "./context/ThemeContext";
import { AddCustomerPage } from "./pages/AddCustomerPage";
import { AddUserPage } from "./pages/AddUserPage";
import { BulkEntryPage } from "./pages/BulkEntryPage";
import { CustomerDetailPage } from "./pages/CustomerDetailPage";
import { CustomersPage } from "./pages/CustomersPage";
import { EditUserPage } from "./pages/EditUserPage";
import { LoginPage } from "./pages/LoginPage";
import { MyAccountPage } from "./pages/MyAccountPage";
import { UsersPage } from "./pages/UsersPage";
import "./App.css";
import "./styles/dashboard.css";

const ReportsPage = lazy(() =>
  import("./pages/ReportsPage").then((module) => ({
    default: module.ReportsPage,
  }))
);

const DashboardPage = lazy(() =>
  import("./pages/DashboardPage").then((module) => ({
    default: module.DashboardPage,
  }))
);

function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route element={<PublicOnlyRoute />}>
              <Route path="/login" element={<LoginPage />} />
            </Route>

            <Route
              element={
                <ProtectedRoute allowedRoles={["superadmin", "admin", "user"]} />
              }
            >
              <Route element={<DashboardLayout />}>
                <Route
                  path="/dashboard"
                  element={
                    <Suspense fallback={<div className="dashboard-loading">Loading dashboard…</div>}>
                      <DashboardPage />
                    </Suspense>
                  }
                />
                <Route path="/customers" element={<CustomersPage />} />
                <Route path="/customers/:id" element={<CustomerDetailPage />} />
                <Route
                  element={
                    <ProtectedRoute allowedRoles={["superadmin", "admin"]} />
                  }
                >
                  <Route path="/customers/new" element={<AddCustomerPage />} />
                </Route>
                <Route
                  path="/bulk-entry"
                  element={<BulkEntryPage />}
                />
                <Route
                  path="/reports"
                  element={
                    <Suspense fallback={<div className="dashboard-loading">Loading reports…</div>}>
                      <ReportsPage />
                    </Suspense>
                  }
                />
                <Route
                  element={<ProtectedRoute allowedRoles={["superadmin"]} />}
                >
                  <Route path="/users/new" element={<AddUserPage />} />
                </Route>
                <Route
                  element={
                    <ProtectedRoute allowedRoles={["superadmin", "admin"]} />
                  }
                >
                  <Route path="/users" element={<UsersPage />} />
                  <Route path="/users/:id" element={<EditUserPage />} />
                </Route>
                <Route path="/account" element={<MyAccountPage />} />
              </Route>
            </Route>

            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  );
}

export default App;