import { Edit3, LogOut, User } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import FormInput from "@/shared/components/forms/FormInput.jsx";
import Button from "@/shared/components/ui/Button.jsx";
import ErrorMessage from "@/shared/components/ui/ErrorMessage.jsx";
import Modal from "@/shared/components/ui/Modal.jsx";
import PageHeader from "@/shared/components/ui/PageHeader.jsx";
import { useAuth } from "@/features/auth/context/AuthContext.jsx";
import { getPublicAuthError } from "@/features/auth/services/authService.js";
import { useToast } from "@/shared/context/ToastContext.jsx";
import EncryptedMedicineHistoryPanel from "../components/EncryptedMedicineHistoryPanel.jsx";
import PharmacyProfileCatalogueManager from "../components/PharmacyProfileCatalogueManager.jsx";
import PrescriptionHistoryPanel from "../components/PrescriptionHistoryPanel.jsx";

export default function Profile() {
  const { userProfile, currentUser, logout, saveUserProfile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [loggingOut, setLoggingOut] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [form, setForm] = useState({ fullName: "", city: "" });
  const name =
    userProfile?.fullName || currentUser?.displayName || "CureWise User";
  const email = userProfile?.email || currentUser?.email || "Not connected";

  const openEditor = () => {
    setForm({
      fullName: name === "CureWise User" ? "" : name,
      city: userProfile?.city || "",
    });
    setSaveError("");
    setIsEditing(true);
  };

  const closeEditor = () => {
    if (!isSaving) setIsEditing(false);
  };

  const updateField = (field, value) => {
    setForm((currentForm) => ({ ...currentForm, [field]: value }));
  };

  const handleSave = async (event) => {
    event.preventDefault();
    setSaveError("");

    const fullName = form.fullName.trim().replace(/\s+/g, " ");
    const city = form.city.trim().replace(/\s+/g, " ");

    if (fullName.length < 2) {
      setSaveError("Enter a full name with at least 2 characters.");
      return;
    }

    setIsSaving(true);
    try {
      await saveUserProfile({ fullName, city });
      setIsEditing(false);
      showToast("Your profile has been updated.", "success");
    } catch (error) {
      setSaveError(
        getPublicAuthError(
          error,
          "Your profile could not be saved. Please try again.",
        ),
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      navigate("/login", { replace: true });
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <>
      <PageHeader
        actions={
          <div className="flex flex-wrap gap-3">
            <Button icon={Edit3} onClick={openEditor} variant="secondary">
              Edit Profile
            </Button>
            <Button
              icon={LogOut}
              isLoading={loggingOut}
              onClick={handleLogout}
              variant="secondary"
            >
              Log out
            </Button>
          </div>
        }
        description="Manage your personal information."
        title="My Profile"
      />
      <div className="grid gap-6 xl:grid-cols-[360px_1fr]">
        <section className="app-card p-8 text-center">
          <div className="mx-auto flex h-32 w-32 items-center justify-center rounded-full bg-brand-600 text-4xl font-extrabold text-white">
            {name
              .split(" ")
              .slice(0, 2)
              .map((part) => part[0])
              .join("")
              .toUpperCase()}
          </div>
          <h2 className="mt-6 text-2xl font-extrabold text-ink">{name}</h2>
          <p className="mt-2 text-muted">
            {userProfile?.city || "City not set"}
          </p>
        </section>
        <section className="app-card p-8">
          <h2 className="text-2xl font-extrabold text-ink">
            Personal Information
          </h2>
          <div className="mt-8 grid gap-5 md:grid-cols-2">
            <InfoBlock label="Full name" value={name} />
            <InfoBlock label="Email" value={email} />
            <InfoBlock
              label="Account type"
              value={
                userProfile?.role === "pharmacy"
                  ? "Pharmacy"
                  : userProfile?.role === "distributor"
                    ? "Distributor"
                    : "User"
              }
            />
            <InfoBlock label="City" value={userProfile?.city || "Not set"} />
          </div>
        </section>
      </div>
      {(userProfile?.role || "user") === "user" && (
        <>
          <EncryptedMedicineHistoryPanel currentUser={currentUser} />
          <PrescriptionHistoryPanel className="mt-6" currentUser={currentUser} />
        </>
      )}
      {userProfile?.role === "pharmacy" && (
        <PharmacyProfileCatalogueManager
          currentUser={currentUser}
          userProfile={userProfile}
        />
      )}
      <Modal
        badge="Account details"
        isOpen={isEditing}
        onClose={closeEditor}
        title="Edit profile"
      >
        {saveError ? (
          <div className="mb-5">
            <ErrorMessage message={saveError} />
          </div>
        ) : null}
        <form className="grid gap-5" onSubmit={handleSave}>
          <FormInput
            autoComplete="name"
            id="profile-full-name"
            label="Full name"
            maxLength={80}
            onChange={(event) => updateField("fullName", event.target.value)}
            required
            value={form.fullName}
          />
          <FormInput
            autoComplete="address-level2"
            helpText="Leave this blank if you prefer not to add a city."
            id="profile-city"
            label="City"
            maxLength={80}
            onChange={(event) => updateField("city", event.target.value)}
            placeholder="e.g. Islamabad (F-10, G-9, Blue Area)"
            value={form.city}
          />
          <FormInput
            disabled
            helpText="Your sign-in email cannot be changed here."
            id="profile-email"
            label="Email"
            type="email"
            value={email}
          />
          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <Button
              disabled={isSaving}
              onClick={closeEditor}
              type="button"
              variant="secondary"
            >
              Cancel
            </Button>
            <Button isLoading={isSaving} type="submit">
              Save changes
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

function InfoBlock({ label, value }) {
  return (
    <div>
      <div className="mb-2 flex items-center gap-2 text-sm font-bold text-slate-700">
        <User className="h-4 w-4 text-muted" />
        {label}
      </div>
      <div className="rounded-2xl border border-slate-200 bg-brand-50 px-4 py-3 text-ink">
        {value}
      </div>
    </div>
  );
}
