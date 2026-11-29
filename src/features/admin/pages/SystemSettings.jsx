import { Settings } from "lucide-react";
import EmptyState from "@/shared/components/ui/EmptyState.jsx";
import PageHeader from "@/shared/components/ui/PageHeader.jsx";

export default function SystemSettings() {
  return (
    <>
      <PageHeader
        description="Manage safety configuration, prohibited categories, and system notices."
        icon={Settings}
        title="System Settings"
      />
      <EmptyState
        description="System settings are not connected in this build."
        icon={Settings}
        message="No settings have been configured yet."
        title="System settings"
      />
    </>
  );
}
