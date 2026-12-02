import { useState } from "react";
import { Outlet } from "react-router-dom";
import { patientNavigation } from "@/shared/constants/appConstants.js";
import MobileMenu from "./MobileMenu.jsx";
import Navbar from "./Navbar.jsx";

export default function PublicLayout() {
  const [menuOpen, setMenuOpen] = useState(false);

  const publicLinks = [
    { label: "Home", path: "/" },
    ...patientNavigation.slice(1, 5),
    { label: "Login", path: "/login" },
    { label: "Signup", path: "/signup" },
  ];

  return (
    <div className="min-h-screen bg-white">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-brand-600 focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>
      <Navbar onMenuClick={() => setMenuOpen(true)} />
      <div id="main-content" tabIndex={-1} className="focus:outline-none">
        <Outlet />
      </div>
      <MobileMenu
        isOpen={menuOpen}
        links={publicLinks}
        onClose={() => setMenuOpen(false)}
        title="CureWise"
      />
    </div>
  );
}
