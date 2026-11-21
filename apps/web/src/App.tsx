import { Route, Routes } from "react-router-dom";
import { PublicLayout } from "./components/Layout";
import { HomePage } from "./pages/Home";
import { EventsPage } from "./pages/Events";
import { PaharePage } from "./pages/Pahare";
import { ParayanPage } from "./pages/Parayan";
import { AartiPage } from "./pages/Aarti";
import { LookupPage } from "./pages/Lookup";
import { NotFoundPage } from "./pages/NotFound";
import { ManagementLoginPage } from "./pages/management/Login";
import { ChangePasswordPage } from "./pages/management/ChangePassword";
import { ManagementLayout } from "./pages/management/ManagementLayout";
import { AccountsPage } from "./pages/management/Accounts";
import { DashboardPage } from "./pages/management/Dashboard";
import { DevoteesPage } from "./pages/management/Devotees";
import { EventsAdminPage } from "./pages/management/EventsAdmin";
import { PahareAdminPage } from "./pages/management/PahareAdmin";
import { ParayanAdminPage } from "./pages/management/ParayanAdmin";
import { AartiAdminPage } from "./pages/management/AartiAdmin";
import { ReportsPage } from "./pages/management/Reports";
import { AuditPage } from "./pages/management/Audit";
import { SettingsPage } from "./pages/management/Settings";

export function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<HomePage />} />
        <Route path="events" element={<EventsPage />} />
        <Route path="pahare" element={<PaharePage />} />
        <Route path="parayan" element={<ParayanPage />} />
        <Route path="aarti" element={<AartiPage />} />
        <Route path="lookup" element={<LookupPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>

      <Route path="/management/login" element={<ManagementLoginPage />} />
      <Route path="/management/change-password" element={<ChangePasswordPage />} />
      <Route path="/management" element={<ManagementLayout />}>
        <Route index element={<DashboardPage />} />
        <Route path="devotees" element={<DevoteesPage />} />
        <Route path="events" element={<EventsAdminPage />} />
        <Route path="pahare" element={<PahareAdminPage />} />
        <Route path="parayan" element={<ParayanAdminPage />} />
        <Route path="aarti" element={<AartiAdminPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="accounts" element={<AccountsPage />} />
        <Route path="audit" element={<AuditPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
    </Routes>
  );
}
