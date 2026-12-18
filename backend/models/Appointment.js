import mongoose from "mongoose";

const appointmentSchema = new mongoose.Schema(
  {
    userId: { type: String, default: "" },
    patientUid: { type: String, default: "" },
    patientEmail: { type: String, default: "" },
    patientName: { type: String, default: "Patient" },
    doctorName: { type: String, required: true, trim: true },
    doctor: { type: String, trim: true },
    date: { type: String, required: true, trim: true },
    timeSlot: { type: String, required: true, trim: true },
    symptoms: { type: String, default: "General Consultation", trim: true },
    reason: { type: String, trim: true },
    diagnosis: { type: String, default: "", trim: true },
    clinicalDiagnosis: { type: String, default: "", trim: true },
    medications: { type: String, default: "", trim: true },
    prescription: { type: String, default: "", trim: true },
    followUp: { type: String, default: "", trim: true },
    followUpInstructions: { type: String, default: "", trim: true },
    prescribedBy: { type: String, default: "", trim: true },
    prescribedAt: { type: String, default: "", trim: true },
    status: {
      type: String,
      enum: [
        "PENDING",
        "CONFIRMED",
        "APPROVED",
        "REJECTED",
        "COMPLETED",
        "Pending",
        "Confirmed",
        "Approved",
        "Scheduled",
        "Cancelled",
      ],
      default: "PENDING",
    },
  },
  { timestamps: true },
);

const Appointment =
  mongoose.models.Appointment ||
  mongoose.model("Appointment", appointmentSchema);

export { Appointment };
export default Appointment;
