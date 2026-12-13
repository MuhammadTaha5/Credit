import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { DashboardLayout } from "./components/DashboardLayout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { PublicOnlyRoute } from "./components/PublicOnlyRoute";
import { AuthProvider } from "./context/AuthContext";
import { ThemeProvider } from "./context/ThemeContext";
import { AddUserPage } from "./pages/AddUserPage";
import { DashboardPage } from "./pages/DashboardPage";
import { EditUserPage } from "./pages/EditUserPage";
import { LoginPage } from "./pages/LoginPage";
import { ModulePlaceholderPage } from "./pages/ModulePlaceholderPage";
import { MyAccountPage } from "./pages/MyAccountPage";
import { UsersPage } from "./pages/UsersPage";
import "./App.css";
import "./styles/dashboard.css";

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
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route
                  path="/customers"
                  element={
                    <ModulePlaceholderPage
                      title="Customers"
                      description="Customer profiles, credit limits, and running balances will appear here once connected."
                    />
                  }
                />
                <Route
                  path="/bulk-entry"
                  element={
                    <ModulePlaceholderPage
                      title="Bulk Entry"
                      description="Fast multi-row credit and payment entry workspace will appear here."
                    />
                  }
                />
                <Route
                  path="/reports"
                  element={
                    <ModulePlaceholderPage
                      title="Reports"
                      description="Ledger summaries, aging reports, and statement exports will appear here."
                    />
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