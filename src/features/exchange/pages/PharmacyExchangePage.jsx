import {
  ArrowLeftRight,
  Building2,
  FileSpreadsheet,
  Plus,
  Truck,
} from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/features/auth/context/AuthContext.jsx";
import Button from "@/shared/components/ui/Button.jsx";
import PageHeader from "@/shared/components/ui/PageHeader.jsx";
import BranchListPanel from "../components/BranchListPanel.jsx";
import PostRequestModal from "../components/PostRequestModal.jsx";
import ShareCatalogueModal from "../components/ShareCatalogueModal.jsx";

export default function PharmacyExchangePage() {
  const { userProfile } = useAuth();
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);

  const isPharmacy =
    userProfile?.status === "active" &&
    ["pharmacy", "admin"].includes(userProfile?.role);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pharmacy Branch Exchange"
        description="Connect directly with verified pharmacy branches to chat, share live stock catalogues, and query branch inventory."
        icon={ArrowLeftRight}
        actions={
          isPharmacy ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                icon={FileSpreadsheet}
                onClick={() => setShowShareModal(true)}
              >
                Share Catalogue with Branch
              </Button>
              <Button icon={Plus} onClick={() => setShowRequestModal(true)}>
                Post Request for Distributors
              </Button>
            </div>
          ) : null
        }
      />

      {!isPharmacy && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          Only verified pharmacy accounts can connect branches, chat with
          branches, or share stock catalogues.
        </div>
      )}

      {/* Clean section bar + link to Distributor Requests */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2 px-1 text-sm font-extrabold text-brand-700">
          <Building2 className="h-4 w-4" />
          <span>Branch Chat & Stock Sharing</span>
        </div>
        {isPharmacy && (
          <a
            href="/distributor-requests"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-brand-700 hover:underline"
          >
            <Truck className="h-4 w-4" />
            View My Distributor Requests & Offers →
          </a>
        )}
      </div>

      {/* 3-Column Branch Chat & Catalogue Layout */}
      <div className="app-card overflow-hidden">
        <BranchListPanel currentUser={userProfile} />
      </div>

      {isPharmacy && (
        <>
          <PostRequestModal
            isOpen={showRequestModal}
            onClose={() => setShowRequestModal(false)}
            user={userProfile}
          />
          <ShareCatalogueModal
            isOpen={showShareModal}
            onClose={() => setShowShareModal(false)}
            user={userProfile}
          />
        </>
      )}
    </div>
  );
}
