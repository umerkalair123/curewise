import { FileText } from "lucide-react";
import EmptyState from "@/shared/components/ui/EmptyState.jsx";
import PageHeader from "@/shared/components/ui/PageHeader.jsx";

export default function Reports() {
  return (
    <>
      <PageHeader
        description="View system reports and activity summaries."
        title="Reports"
      />
      <EmptyState
        description="Reports will appear here once the new pharmacy exchange system is connected."
        icon={FileText}
        title="No reports yet."
      />
    </>
  );
}