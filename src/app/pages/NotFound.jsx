import { SearchX } from "lucide-react";
import { Link } from "react-router-dom";
import Button from "@/shared/components/ui/Button.jsx";
import EmptyState from "@/shared/components/ui/EmptyState.jsx";

export default function NotFound() {
  return (
    <main className="min-h-screen bg-brand-50 p-6">
      <div className="mx-auto flex min-h-[calc(100vh-3rem)] max-w-3xl items-center">
        <EmptyState
          description="The page you opened does not exist in CureWise."
          icon={SearchX}
          message="Check the URL or return to the home page."
          title="Page not found"
        >
          <Button as={Link} to="/">
            Go Home
          </Button>
        </EmptyState>
      </div>
    </main>
  );
}
