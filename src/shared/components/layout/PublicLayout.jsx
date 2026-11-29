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
      <Navbar onMenuClick={() => setMenuOpen(true)} />
      <Outlet />
      <MobileMenu
        isOpen={menuOpen}
        links={publicLinks}
        onClose={() => setMenuOpen(false)}
        title="CureWise"
      />
    </div>
  );
}
