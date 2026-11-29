import { getFormattedMedicineName } from "@/features/medicines/domain/medicineFormatters.js";
import Modal from "@/shared/components/ui/Modal.jsx";
import MedicineDetailsContent from "./MedicineDetailsContent.jsx";

export default function MedicineDetailsDialog({
  medicine,
  isOpen,
  onClose,
  isAlternative = false,
}) {
  if (!medicine) {
    return null;
  }

  return (
    <Modal
      badge={isAlternative ? "Possible alternative" : ""}
      isOpen={isOpen}
      onClose={onClose}
      size="lg"
      title={getFormattedMedicineName(medicine)}
    >
      <MedicineDetailsContent medicine={medicine} />
    </Modal>
  );
}
