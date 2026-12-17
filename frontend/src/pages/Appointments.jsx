import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { useAuth } from "../context/AuthContext";

const API_BASE = "https://true-care-i4or.onrender.com/api";

const DOCTORS = [
  {
    id: "dr-mahmudul-hasan",
    name: "Dr. Mahmudul Hasan — Orthopedics & Trauma Care",
  },
  { id: "dr-nusrat-jahan", name: "Dr. Nusrat Jahan — Neurology & Stroke Care" },
  {
    id: "dr-arif-islam",
    name: "Dr. Ariful Islam — Cardiology & Internal Medicine",
  },
  { id: "dr-farhana-akter", name: "Dr. Farhana Akter — General Medicine" },
];

const TIME_SLOTS = ["09:30 AM", "11:00 AM", "02:30 PM", "04:30 PM", "07:00 PM"];

function getDefaultDate() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return d.toISOString().split("T")[0];
}

function normalizeAppointment(item, idx = 0) {
  return {
    _id: String(item?._id || item?.id || `appt-${idx}`),
    doctorName:
      item?.doctorName ||
      item?.doctor ||
      item?.specialist ||
      "Specialist Doctor",
    date: item?.date || item?.appointmentDate || item?.preferredDate || "",
    timeSlot: item?.timeSlot || item?.slot || item?.time || "",
    symptoms:
      item?.symptoms || item?.reason || item?.chiefComplaint || "Consultation",
    status: String(item?.status || "PENDING").toUpperCase(),
    diagnosis: item?.diagnosis || item?.clinicalDiagnosis || "",
    medications: item?.medications || item?.prescription || "",
    followUp: item?.followUp || item?.followUpInstructions || "",
    prescribedBy: item?.prescribedBy || "",
  };
}

function isApprovedForVideoCall(status) {
  return ["CONFIRMED", "APPROVED", "SCHEDULED", "COMPLETED"].includes(
    String(status || "").toUpperCase(),
  );
}

function getStatusBadgeClass(status) {
  const normalized = String(status || "PENDING").toUpperCase();
  if (["CONFIRMED", "APPROVED", "SCHEDULED"].includes(normalized)) {
    return "bg-emerald-50 text-emerald-800 border-emerald-200";
  }
  if (normalized === "REJECTED" || normalized === "CANCELLED") {
    return "bg-red-50 text-red-700 border-red-200";
  }
  if (normalized === "COMPLETED") {
    return "bg-blue-50 text-blue-800 border-blue-200";
  }
  return "bg-amber-50 text-amber-800 border-amber-200";
}

export default function Appointments() {
  const { currentUser } = useAuth();

  const [doctorName, setDoctorName] = useState(DOCTORS[0].name);
  const [date, setDate] = useState(getDefaultDate());
  const [timeSlot, setTimeSlot] = useState(TIME_SLOTS[0]);
  const [symptoms, setSymptoms] = useState("");
  const [appointments, setAppointments] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const fetchAppointments = useCallback(async () => {
    if (!currentUser) {
      setLoadingList(false);
      return;
    }
    try {
      const token = await currentUser.getIdToken();
      const res = await axios.get(`${API_BASE}/appointments/my`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const list = Array.isArray(res.data)
        ? res.data
        : Array.isArray(res.data?.appointments)
          ? res.data.appointments
          : [];
      setAppointments(list.map((item, idx) => normalizeAppointment(item, idx)));
    } catch (err) {
      console.error("Failed to load appointments:", err);
    } finally {
      setLoadingList(false);
    }
  }, [currentUser]);

  useEffect(() => {
    fetchAppointments();
  }, [fetchAppointments]);

  const handleBookAppointment = async e => {
    e.preventDefault();
    setErrorMsg("");
    setSuccessMsg("");

    if (!date) {
      setErrorMsg("Please select a preferred date.");
      return;
    }
    if (!symptoms.trim()) {
      setErrorMsg("Please enter primary symptoms or reason for visit.");
      return;
    }

    setSubmitting(true);
    try {
      const headers = currentUser
        ? { Authorization: `Bearer ${await currentUser.getIdToken()}` }
        : {};

      const payload = {
        doctorName,
        doctor: doctorName,
        date,
        appointmentDate: date,
        timeSlot,
        slot: timeSlot,
        symptoms: symptoms.trim(),
        reason: symptoms.trim(),
        status: "PENDING",
      };

      const res = await axios.post(`${API_BASE}/appointments`, payload, {
        headers,
      });

      const created = normalizeAppointment(
        res.data?.appointment || res.data || payload,
        0,
      );
      setAppointments(prev => [created, ...prev]);
      setSymptoms("");
      setSuccessMsg(
        `Appointment request sent for ${doctorName}. Video call unlocks once Admin approves it.`,
      );
      await fetchAppointments();
    } catch (err) {
      const serverMessage =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        (err?.response?.status
          ? `Request failed (HTTP ${err.response.status}).`
          : "Network error reaching backend server.");
      setErrorMsg(serverMessage);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <Link
        to="/dashboard"
        className="text-blue-600 hover:underline mb-3 inline-block font-semibold text-sm"
      >
        &larr; Back to Dashboard
      </Link>

      <div className="mb-8">
        <div className="flex items-center gap-2.5 flex-wrap">
          <h1 className="text-3xl font-extrabold text-slate-900">
            Specialist Consultations, Telemedicine & Digital Rx
          </h1>
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-100 text-emerald-800">
            Free Service
          </span>
        </div>
        <p className="text-slate-600 text-sm mt-1">
          Book outpatient visits, join live browser video consultations after
          approval, and download signed prescriptions.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <form
          onSubmit={handleBookAppointment}
          className="lg:col-span-5 bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4"
        >
          <div>
            <h2 className="text-xl font-extrabold text-slate-900">
              Book a Specialist
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Requests start as pending until approved by Admin.
            </p>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
              {successMsg}
            </div>
          )}

          <div>
            <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
              Specialist Doctor
            </label>
            <select
              value={doctorName}
              onChange={e => setDoctorName(e.target.value)}
              className="w-full p-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-800"
            >
              {DOCTORS.map(doc => (
                <option key={doc.id} value={doc.name}>
                  {doc.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                Preferred Date
              </label>
              <input
                type="date"
                value={date}
                onChange={e => setDate(e.target.value)}
                className="w-full p-3 rounded-xl border border-slate-200 text-sm text-slate-800"
              />
            </div>

            <div>
              <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
                Time Slot
              </label>
              <select
                value={timeSlot}
                onChange={e => setTimeSlot(e.target.value)}
                className="w-full p-3 rounded-xl border border-slate-200 bg-white text-sm text-slate-800"
              >
                {TIME_SLOTS.map(slot => (
                  <option key={slot} value={slot}>
                    {slot}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-black uppercase tracking-wider text-slate-500 mb-1.5">
              Primary Symptoms / Reason for Visit
            </label>
            <textarea
              rows={3}
              value={symptoms}
              onChange={e => setSymptoms(e.target.value)}
              placeholder="Describe symptoms, duration, or consultation goal..."
              className="w-full p-3 rounded-xl border border-slate-200 text-sm text-slate-800"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3.5 rounded-xl bg-[#1B5E4A] hover:bg-[#154b3b] text-white font-bold text-sm transition cursor-pointer disabled:opacity-50"
          >
            {submitting ? "Submitting..." : "Confirm Booking Request"}
          </button>
        </form>

        <div className="lg:col-span-7 bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
          <h2 className="text-lg font-extrabold text-slate-900 mb-4">
            Your Scheduled Visits & Prescriptions ({appointments.length})
          </h2>

          {loadingList ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              Loading appointments...
            </p>
          ) : appointments.length === 0 ? (
            <div className="p-10 rounded-2xl border border-slate-100 text-center text-xs text-slate-400">
              No specialist appointments booked yet. Use the form on the left to
              schedule your first visit.
            </div>
          ) : (
            <div className="space-y-3">
              {appointments.map(appt => {
                const canJoinVideo = isApprovedForVideoCall(appt.status);
                const hasPrescription = Boolean(
                  appt.diagnosis || appt.medications || appt.followUp,
                );
                return (
                  <div
                    key={appt._id}
                    className="p-4 rounded-2xl border border-slate-200 space-y-3"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <h3 className="font-extrabold text-sm text-slate-900">
                          {appt.doctorName}
                        </h3>
                        <p className="text-xs text-slate-600 mt-0.5">
                          {appt.symptoms}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-1">
                          {appt.date}{" "}
                          {appt.timeSlot ? `• ${appt.timeSlot}` : ""}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap self-start sm:self-center">
                        <span
                          className={`px-3 py-1 rounded-full text-[11px] font-bold border ${getStatusBadgeClass(
                            appt.status,
                          )}`}
                        >
                          {appt.status}
                        </span>

                        {canJoinVideo ? (
                          <a
                            href={`https://meet.jit.si/truecare-${encodeURIComponent(
                              appt._id,
                            )}`}
                            target="_blank"
                            rel="noreferrer"
                            className="px-3 py-1.5 rounded-xl bg-[#1B5E4A] hover:bg-[#154b3b] text-white text-xs font-bold transition"
                          >
                            Join Video Call
                          </a>
                        ) : (
                          <span className="px-2.5 py-1 rounded-xl bg-slate-100 text-slate-500 text-[11px] font-semibold">
                            Video after approval
                          </span>
                        )}
                      </div>
                    </div>

                    {hasPrescription && (
                      <div className="pt-3 border-t border-slate-100 text-xs space-y-1 text-slate-700">
                        {appt.diagnosis && (
                          <p>
                            <span className="font-bold text-slate-900">
                              Diagnosis:
                            </span>{" "}
                            {appt.diagnosis}
                          </p>
                        )}
                        {appt.medications && (
                          <p>
                            <span className="font-bold text-slate-900">
                              Rx / Medications:
                            </span>{" "}
                            {appt.medications}
                          </p>
                        )}
                        {appt.followUp && (
                          <p>
                            <span className="font-bold text-slate-900">
                              Follow-up:
                            </span>{" "}
                            {appt.followUp}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
