import { Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Button from "@/shared/components/ui/Button.jsx";
import DataTable from "@/shared/components/ui/DataTable.jsx";
import PageHeader from "@/shared/components/ui/PageHeader.jsx";
import StatusBadge from "@/shared/components/ui/StatusBadge.jsx";
import { useToast } from "@/shared/context/ToastContext.jsx";
import ConfirmActionModal from "@/features/marketplace/components/ConfirmActionModal.jsx";
import {
  marketplaceConditionLabel,
  marketplaceOfferLabel,
  postCategoryLabel,
} from "@/features/marketplace/domain/marketplaceFormatting.js";
import {
  deleteMarketplaceListing,
  getMarketplaceListings,
} from "@/features/marketplace/services/marketplaceService.js";

export default function ExchangeModeration() {
  const { showToast } = useToast();
  const [rows, setRows] = useState([]);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const load = useCallback(async () => {
    try {
      setRows(await getMarketplaceListings({ includeAll: true }));
    } catch (error) {
      if (import.meta.env.DEV)
        console.error("Exchange oversight failed", error);
      showToast("Exchange listings could not be loaded.", "error");
    }
  }, [showToast]);
  useEffect(() => {
    void load();
  }, [load]);

  const columns = [
    { key: "itemName", label: "Item" },
    {
      key: "postCategory",
      label: "Type",
      render: (row) => postCategoryLabel(row.postCategory),
    },
    { key: "quantity", label: "Quantity" },
    {
      key: "condition",
      label: "Condition",
      render: (row) =>
        marketplaceConditionLabel(row.condition) || "Not applicable",
    },
    {
      key: "offerType",
      label: "Offer",
      render: (row) => marketplaceOfferLabel(row.offerType) || "Request",
    },
    { key: "location", label: "Location" },
    {
      key: "status",
      label: "Status",
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: "actions",
      label: "Actions",
      render: (row) => (
        <div className="flex flex-wrap gap-2">
          <Button
            as={Link}
            to={`/admin/exchanges/listing/${row.id}`}
            variant="secondary"
          >
            View
          </Button>
          <Button
            icon={Trash2}
            onClick={() => setDeleteTarget(row)}
            variant="danger"
          >
            Delete
          </Button>
        </div>
      ),
    },
  ];

  return (
    <>
      <PageHeader
        description="Review medicine offers, requests, and equipment posts."
        title="Marketplace Listings"
      />
      <DataTable
        columns={columns}
        emptyMessage="No marketplace listings found."
        rows={rows}
      />
      <ConfirmActionModal
        actionLabel="Delete listing"
        danger
        description="This permanently removes the marketplace listing and any linked listing image. This action cannot be undone."
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          try {
            await deleteMarketplaceListing(deleteTarget);
            setRows((current) =>
              current.filter((item) => item.id !== deleteTarget.id),
            );
            showToast("Marketplace listing deleted.", "success");
          } catch (error) {
            if (import.meta.env.DEV) {
              console.error("Marketplace listing deletion failed", error);
            }
            showToast("The marketplace listing could not be deleted.", "error");
          } finally {
            setDeleteTarget(null);
          }
        }}
        title="Delete this marketplace listing?"
      />
    </>
  );
}
