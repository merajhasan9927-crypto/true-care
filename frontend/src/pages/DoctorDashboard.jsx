import { useState, useEffect } from "react";
import axios from "axios";
import { useAuth } from "../context/AuthContext";

const API_BASE = "https://true-care-i4or.onrender.com/api";

// Safely convert prescription (whether string or object) into readable text
function formatPrescriptionText(rx) {
  if (!rx) return "";
  if (typeof rx === "string") return rx;
  if (typeof rx === "object") {
    const parts = [];
    if (rx.diagnosisSummary) parts.push(`Diagnosis: ${rx.diagnosisSummary}`);
    if (Array.isArray(rx.medications) && rx.medications.length > 0) {
      const meds = rx.medications
        .map(m =>
          typeof m === "string"
            ? m
            : [m.name, m.dosage, m.frequency, m.duration]
                .filter(Boolean)
                .join(" - "),
        )
        .join(", ");
      parts.push(`Medications: ${meds}`);
    } else if (typeof rx.medications === "string" && rx.medications) {
      parts.push(`Medications: ${rx.medications}`);
    }
    if (rx.doctorAdvice) parts.push(`Advice: ${rx.doctorAdvice}`);
    return parts.join(" | ");
  }
  return String(rx);
}

export default function DoctorDashboard() {
  const { currentUser, dbUser } = useAuth();
  const [appointments, setAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState(null);
  const [form, setForm] = useState({
    diagnosis: "",
    prescription: "",
    doctorNotes: "",
  });
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const fetchQueue = async () => {
    if (!currentUser) return;
    try {
      const token = await currentUser.getIdToken();
      const res = await axios.get(`${API_BASE}/appointments/doctor/queue`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setAppointments(res.data?.appointments || []);
    } catch (err) {
      console.error("Error loading doctor queue:", err);
      setFeedback({
        type: "error",
        text: err.response?.data?.message || "Failed to load patient queue.",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQueue();
  }, [currentUser]);

  const handleOpenConsult = appt => {
    setSelectedId(appt._id);
    const rxObj =
      appt.prescription && typeof appt.prescription === "object"
        ? appt.prescription
        : null;

    setForm({
      diagnosis: appt.diagnosis || rxObj?.diagnosisSummary || "",
      prescription: rxObj
        ? Array.isArray(rxObj.medications)
          ? rxObj.medications
              .map(m => (typeof m === "string" ? m : m.name || ""))
              .join(", ")
          : rxObj.medications || ""
        : appt.prescription || "",
      doctorNotes: appt.doctorNotes || rxObj?.doctorAdvice || "",
    });
    setFeedback({ type: "", text: "" });
  };

  const handleSavePrescription = async e => {
    e.preventDefault();
    if (!selectedId) return;
    setSaving(true);
    setFeedback({ type: "", text: "" });

    try {
      const token = await currentUser.getIdToken();
      await axios.put(
        `${API_BASE}/appointments/${selectedId}/prescribe`,
        form,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      setFeedback({
        type: "success",
        text: "Prescription issued and consultation marked Completed.",
      });
      setSelectedId(null);
      fetchQueue();
    } catch (err) {
      setFeedback({
        type: "error",
        text: err.response?.data?.message || "Failed to issue prescription.",
      });
    } finally {
      setSaving(false);
    }
  };

  const pendingCount = appointments.filter(
    a => String(a.status || "").toUpperCase() === "PENDING",
  ).length;

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <div className="mb-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <span className="text-[11px] font-black uppercase tracking-widest text-blue-600">
            Clinical Portal • Doctor Workspace
          </span>
          <h1 className="text-3xl font-extrabold text-slate-900 mt-1">
            Dr. {dbUser?.name || currentUser?.email?.split("@")[0]}
          </h1>
          <p className="text-sm text-slate-600">
            Review patient consultations, record clinical diagnoses, and issue
            digital prescriptions.
          </p>
        </div>
        <div className="bg-blue-50 border border-blue-200 px-4 py-2.5 rounded-2xl text-xs font-bold text-blue-800">
          Active Queue: {pendingCount} Pending
        </div>
      </div>

      {feedback.text && (
        <div
          className={`p-3.5 rounded-xl mb-6 text-xs font-bold ${
            feedback.type === "success"
              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
              : "bg-red-50 text-red-700 border border-red-200"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {loading ? (
        <p className="text-slate-500 text-sm">Loading patient queue...</p>
      ) : appointments.length === 0 ? (
        <div className="bg-white p-8 rounded-3xl border border-slate-200 text-center text-sm text-slate-500">
          No patient appointments in your clinical queue right now.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            {appointments.map(appt => {
              const normalizedStatus = String(appt.status || "").toUpperCase();
              const isCompleted = normalizedStatus === "COMPLETED";
              const rxText = formatPrescriptionText(appt.prescription);
              return (
                <div
                  key={appt._id}
                  className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-slate-900 text-base">
                        {appt.patientName || appt.patientEmail || "Patient"}
                      </span>
                      <span
                        className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${
                          isCompleted
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {appt.status || "scheduled"}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Department:{" "}
                      <strong>{appt.department || "General"}</strong> • Date:{" "}
                      {appt.date || "Today"} {appt.time || ""}
                    </p>
                    {appt.reason && (
                      <p className="text-xs text-slate-700 mt-2 bg-slate-50 p-2.5 rounded-xl">
                        <strong>Symptoms / Reason:</strong> {appt.reason}
                      </p>
                    )}
                    {rxText && (
                      <p className="text-xs text-emerald-800 mt-2 bg-emerald-50 p-2.5 rounded-xl">
                        <strong>Rx Issued:</strong> {rxText}
                      </p>
                    )}
                  </div>

                  <button
                    onClick={() => handleOpenConsult(appt)}
                    className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs transition shrink-0 cursor-pointer"
                  >
                    {isCompleted ? "Edit Prescription" : "Consult & Prescribe"}
                  </button>
                </div>
              );
            })}
          </div>

          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm h-fit">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-400 mb-4">
              Digital Prescription Pad
            </h2>

            {!selectedId ? (
              <p className="text-xs text-slate-500 leading-relaxed">
                Select a patient from the queue on the left to record a
                diagnosis and issue a prescription.
              </p>
            ) : (
              <form onSubmit={handleSavePrescription} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Clinical Diagnosis
                  </label>
                  <input
                    type="text"
                    required
                    value={form.diagnosis}
                    onChange={e =>
                      setForm({ ...form, diagnosis: e.target.value })
                    }
                    placeholder="e.g. Acute Viral Pharyngitis"
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Medications & Dosage (Rx)
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={form.prescription}
                    onChange={e =>
                      setForm({ ...form, prescription: e.target.value })
                    }
                    placeholder="e.g. Paracetamol 500mg — 1 tab every 8 hours for 3 days"
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                    Follow-Up Instructions
                  </label>
                  <input
                    type="text"
                    value={form.doctorNotes}
                    onChange={e =>
                      setForm({ ...form, doctorNotes: e.target.value })
                    }
                    placeholder="e.g. Rest, hydration, review in 5 days"
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 py-2.5 bg-[#1B5E4A] hover:bg-[#154b3b] text-white font-bold rounded-xl text-xs transition cursor-pointer disabled:opacity-50"
                  >
                    {saving ? "Issuing..." : "Issue Prescription"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedId(null)}
                    className="px-3 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
