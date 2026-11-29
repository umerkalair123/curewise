import { Bell } from "lucide-react";
import EmptyState from "@/shared/components/ui/EmptyState.jsx";
import PageHeader from "@/shared/components/ui/PageHeader.jsx";

export default function Notifications() {
  return (
    <>
      <PageHeader
        description="View alerts and updates."
        icon={Bell}
        title="Notifications"
      />
      <EmptyState
        description="Notifications will appear here once the system is connected."
        icon={Bell}
        title="No notifications yet."
      />
    </>
  );
}
