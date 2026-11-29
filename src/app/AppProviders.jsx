import { BrowserRouter } from "react-router-dom";
import { AuthProvider } from "@/features/auth/context/AuthContext.jsx";
import { ToastProvider } from "@/shared/context/ToastContext.jsx";
import { ThemeProvider } from "@/shared/context/ThemeContext.jsx";

/** Installs application-wide providers in one documented composition root. */
export default function AppProviders({ children }) {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <ToastProvider>
          <AuthProvider>{children}</AuthProvider>
        </ToastProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}
