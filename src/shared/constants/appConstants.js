import {
    ArrowLeftRight,
    Bell,
    Bot,
    FileSearch,
    Gauge,
    LayoutDashboard,
    PackageSearch,
    Pill,
    Search,
    Settings,
    ShoppingBag,
    Store,
    Truck,
    User,
    Users,
} from "lucide-react";

export const patientNavigation = [
    { label: "Dashboard", path: "/dashboard", icon: LayoutDashboard },
    { label: "Search Medicine", path: "/search-medicine", icon: Search },
    {
        label: "Upload Prescription",
        path: "/upload-prescription",
        icon: FileSearch,
    },
    { label: "AI Assistant", path: "/ai-assistant", icon: Bot },
    { label: "Pharmacy Exchange", path: "/exchange", icon: ArrowLeftRight },
    {
        label: "Distributor Requests",
        path: "/distributor-requests",
        icon: Truck,
    },
    { label: "Supplier Catalogue", path: "/catalogue", icon: ShoppingBag },
    { label: "Notifications", path: "/notifications", icon: Bell },
    { label: "Profile", path: "/profile", icon: User },
];

export function getWorkspaceNavigation(role) {
    if (role === "distributor") {
        return [
            {
                label: "Pharmacy Requests",
                path: "/distributor-requests",
                icon: Truck,
            },
            { label: "Search Medicine", path: "/search-medicine", icon: Search },
            { label: "Supplier Catalogue", path: "/catalogue", icon: ShoppingBag },
            { label: "Notifications", path: "/notifications", icon: Bell },
            { label: "Profile", path: "/profile", icon: User },
        ];
    }

    if (role === "pharmacy") {
        return patientNavigation;
    }

    // General user — clean awareness workspace without B2B clutter
    return [
        { label: "Dashboard", path: "/dashboard", icon: LayoutDashboard },
        { label: "Search Medicine", path: "/search-medicine", icon: Search },
        {
            label: "Upload Prescription",
            path: "/upload-prescription",
            icon: FileSearch,
        },
        { label: "AI Assistant", path: "/ai-assistant", icon: Bot },
        { label: "Notifications", path: "/notifications", icon: Bell },
        { label: "Profile", path: "/profile", icon: User },
    ];
}

export const adminNavigation = [
    { label: "Admin Dashboard", path: "/admin/dashboard", icon: Gauge },
    { label: "Medicine Management", path: "/admin/medicines", icon: Pill },
    { label: "Partner Verification", path: "/admin/pharmacies", icon: Store },
    { label: "Procurement Requests", path: "/admin/procurement", icon: PackageSearch },
    { label: "User Management", path: "/admin/users", icon: Users },
    { label: "Reports", path: "/admin/reports", icon: LayoutDashboard },
    { label: "System Settings", path: "/admin/settings", icon: Settings },
];

export const reviewerRoles = ["admin"];

export const exchangeStatuses = [
    "draft",
    "open",
    "matched",
    "reserved",
    "completed",
    "cancelled",
    "expired",
    "reported",
    "rejected",
];

export const safetyNotice =
    "CureWise provides medicine awareness only. It does not diagnose, prescribe, or replace professional medical advice. Always consult a doctor or pharmacist before using or changing any medicine.";
