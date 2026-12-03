import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import AccessDenied from "@/app/pages/AccessDenied.jsx";
import NotFound from "@/app/pages/NotFound.jsx";
import AdminDashboard from "@/features/admin/pages/AdminDashboard.jsx";
import MedicineManagement from "@/features/admin/pages/MedicineManagement.jsx";
import PharmacyVerification from "@/features/admin/pages/PharmacyVerification.jsx";
import ProcurementRequests from "@/features/admin/pages/ProcurementRequests.jsx";
import Reports from "@/features/admin/pages/Reports.jsx";
import SystemSettings from "@/features/admin/pages/SystemSettings.jsx";
import UserManagement from "@/features/admin/pages/UserManagement.jsx";
import { useAuth } from "@/features/auth/context/AuthContext.jsx";
import ForgotPassword from "@/features/auth/pages/ForgotPassword.jsx";
import Login from "@/features/auth/pages/Login.jsx";
import Signup from "@/features/auth/pages/Signup.jsx";
import VerifyEmail from "@/features/auth/pages/VerifyEmail.jsx";
import DistributorRequestsPage from "@/features/exchange/pages/DistributorRequestsPage.jsx";
import PharmacyStockPage from "@/features/exchange/pages/PharmacyStockPage.jsx";
import SupplierCataloguePage from "@/features/exchange/pages/SupplierCataloguePage.jsx";
import Home from "@/features/home/pages/Home.jsx";
import MedicineDetails from "@/features/medicines/pages/MedicineDetails.jsx";
import MedicineSearch from "@/features/medicines/pages/MedicineSearch.jsx";
import AIAssistant from "@/features/patient/pages/AIAssistant.jsx";
import Dashboard from "@/features/patient/pages/Dashboard.jsx";
import Notifications from "@/features/patient/pages/Notifications.jsx";
import PharmacyConsultation from "@/features/patient/pages/PharmacyConsultation.jsx";
import Profile from "@/features/patient/pages/Profile.jsx";
import UploadPrescription from "@/features/patient/pages/UploadPrescription.jsx";
import DashboardLayout from "@/shared/components/layout/DashboardLayout.jsx";
import PublicLayout from "@/shared/components/layout/PublicLayout.jsx";
import {
    adminNavigation,
    getWorkspaceNavigation,
} from "@/shared/constants/appConstants.js";
import ProtectedRoute from "./ProtectedRoute.jsx";

function UserWorkspaceLayout() {
    const { role } = useAuth();
    const isDistributor = role === "distributor";
    return (
        <DashboardLayout
            ariaLabel="Workspace navigation"
            footer={
                isDistributor
                    ? "CureWise Distributor (DSL) workspace"
                    : role === "pharmacy"
                      ? "CureWise Pharmacy workspace"
                      : "CureWise user workspace"
            }
            homePath={isDistributor ? "/distributor-requests" : "/dashboard"}
            menuTitle="Workspace menu"
            navigation={getWorkspaceNavigation(role)}
            sectionTitle={
                isDistributor
                    ? "Distributor"
                    : role === "pharmacy"
                      ? "Pharmacy"
                      : "Main"
            }
        />
    );
}

const adminLayout = (
    <DashboardLayout
        ariaLabel="Admin navigation"
        footer="Admin workspace"
        homePath="/admin/dashboard"
        menuTitle="Admin menu"
        navigation={adminNavigation}
        sectionTitle="Administration"
    />
);

export default function AppRoutes() {
    return (
        <Routes>
            <Route element={<PublicLayout />}>
                <Route index element={<Home />} />
            </Route>
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/verify-email" element={<VerifyEmail />} />
            <Route path="/access-denied" element={<AccessDenied />} />

            <Route element={<ProtectedRoute />}>
                <Route element={<UserWorkspaceLayout />}>
                    <Route path="/dashboard" element={<Dashboard />} />
                    <Route path="/search-medicine" element={<MedicineSearch />} />
                    <Route path="/medicine/:id" element={<MedicineDetails />} />
                    <Route path="/upload-prescription" element={<UploadPrescription />} />
                    <Route path="/ai-assistant" element={<AIAssistant />} />
                    <Route path="/pharmacy-consultation" element={<PharmacyConsultation />} />
                    <Route element={<ProtectedRoute allowedRoles={["pharmacy", "admin"]} />}>
                        <Route path="/pharmacy-stock" element={<PharmacyStockPage />} />
                        {/* Pharmacy-to-pharmacy exchange was removed; keep old links working. */}
                        <Route path="/exchange" element={<RedirectToStock />} />
                    </Route>
                    <Route element={<ProtectedRoute allowedRoles={["pharmacy", "distributor", "admin"]} />}>
                        <Route path="/distributor-requests" element={<DistributorRequestsPage />} />
                        <Route path="/catalogue" element={<SupplierCataloguePage />} />
                    </Route>
                    <Route path="/notifications" element={<Notifications />} />
                    <Route path="/profile" element={<Profile />} />
                </Route>
            </Route>

            <Route element={<ProtectedRoute allowedRoles={["admin"]} />}>
                <Route element={adminLayout}>
                    <Route path="/admin/dashboard" element={<AdminDashboard />} />
                    <Route path="/admin/medicines" element={<MedicineManagement />} />
                    <Route path="/admin/medicines/:id" element={<MedicineDetails />} />
                    <Route path="/admin/pharmacies" element={<PharmacyVerification />} />
                    <Route path="/admin/procurement" element={<ProcurementRequests />} />
                    <Route path="/admin/users" element={<UserManagement />} />
                    <Route path="/admin/settings" element={<SystemSettings />} />
                    <Route path="/admin/reports" element={<Reports />} />
                </Route>
            </Route>

            <Route path="*" element={<NotFound />} />
        </Routes>
    );
}

function RedirectToStock() {
    const { search } = useLocation();
    return <Navigate replace to={`/pharmacy-stock${search}`} />;
}
