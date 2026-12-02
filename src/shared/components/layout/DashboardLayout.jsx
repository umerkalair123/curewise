import { Menu } from "lucide-react";
import { useState } from "react";
import { Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "@/features/auth/context/AuthContext.jsx";
import Button from "@/shared/components/ui/Button.jsx";
import ThemeToggle from "@/shared/components/ui/ThemeToggle.jsx";
import { useToast } from "@/shared/context/ToastContext.jsx";
import Logo from "./Logo.jsx";
import MobileMenu from "./MobileMenu.jsx";
import Sidebar from "./Sidebar.jsx";
import SandboxModeBanner from "@/features/auth/components/SandboxModeBanner.jsx";

/** Shared responsive shell for patient and admin dashboard routes. */
export default function DashboardLayout({
  ariaLabel,
  footer,
  homePath,
  menuTitle,
  navigation,
  sectionTitle,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const { logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const handleLogout = async () => {
    if (isLoggingOut) return;

    setIsLoggingOut(true);
    try {
      await logout();
      setMenuOpen(false);
      navigate("/login", { replace: true });
    } catch (error) {
      if (import.meta.env.DEV) console.error("Logout failed", error);
      showToast("You could not be logged out. Please try again.", "error");
      setIsLoggingOut(false);
    }
  };

  return (
    <div className="min-h-screen bg-brand-50">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-brand-600 focus:px-4 focus:py-2 focus:text-sm focus:font-bold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>
      <div className="flex">
        <Sidebar
          ariaLabel={ariaLabel}
          footer={footer}
          homePath={homePath}
          isLoggingOut={isLoggingOut}
          navigation={navigation}
          onLogout={handleLogout}
          sectionTitle={sectionTitle}
        />
        <div className="min-w-0 flex-1">
          <SandboxModeBanner />
          <header className="sticky top-0 z-20 flex h-20 items-center justify-between border-b border-slate-200 bg-white/90 px-5 backdrop-blur lg:hidden">
            <Logo to={homePath} />
            <div className="flex items-center gap-2">
              <ThemeToggle />
              <Button
                aria-label="Open menu"
                className="h-11 w-11 px-0"
                icon={Menu}
                onClick={() => setMenuOpen(true)}
                variant="secondary"
              />
            </div>
          </header>
          <main id="main-content" tabIndex={-1} className="page-shell focus:outline-none">
            <Outlet />
          </main>
        </div>
      </div>
      <MobileMenu
        homePath={homePath}
        isOpen={menuOpen}
        isLoggingOut={isLoggingOut}
        links={navigation}
        onClose={() => setMenuOpen(false)}
        onLogout={handleLogout}
        title={menuTitle}
      />
    </div>
  );
}
