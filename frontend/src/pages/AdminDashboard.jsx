import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { useAuth } from "../context/AuthContext";

const API_BASE = "https://true-care-i4or.onrender.com/api";

function normalizeAppointment(item, idx = 0) {
  return {
    _id: String(item?._id || item?.id || `appt-${idx}`),
    doctorName:
      item?.doctorName ||
      item?.doctor ||
      item?.specialist ||
      "Specialist Doctor",
    specialty: item?.specialty || item?.department || "",
    date: item?.date || item?.appointmentDate || item?.preferredDate || "",
    timeSlot: item?.timeSlot || item?.slot || item?.time || "",
    symptoms:
      item?.symptoms || item?.reason || item?.chiefComplaint || "Consultation",
    status: String(item?.status || "PENDING").toUpperCase(),
  };
}

function getStatusBadgeClass(status) {
  const s = String(status || "PENDING").toUpperCase();
  if (s === "CONFIRMED" || s === "APPROVED" || s === "SCHEDULED") {
    return "bg-amber-100 text-amber-800 border-amber-200";
  }
  if (s === "REJECTED" || s === "CANCELLED") {
    return "bg-red-100 text-red-700 border-red-200";
  }
  if (s === "COMPLETED") {
    return "bg-blue-100 text-blue-800 border-blue-200";
  }
  return "bg-amber-50 text-amber-800 border-amber-200";
}

export default function AdminDashboard() {
  const { currentUser } = useAuth();

  const [appointments, setAppointments] = useState([]);
  const [admittedPatients, setAdmittedPatients] = useState([]);
  const [sosAlerts, setSosAlerts] = useState([]);
  const [liveErBeds, setLiveErBeds] = useState(0);

  const [patientName, setPatientName] = useState("");
  const [registeredEmail, setRegisteredEmail] = useState("");
  const [bedUnit, setBedUnit] = useState("");
  const [severity, setSeverity] = useState("Urgent");

  const [loading, setLoading] = useState(true);
  const [submittingBed, setSubmittingBed] = useState(false);
  const [busyApptId, setBusyApptId] = useState("");
  const [feedback, setFeedback] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const getAuthHeaders = useCallback(async () => {
    if (!currentUser) return {};
    try {
      const token = await currentUser.getIdToken();
      return token ? { Authorization: `Bearer ${token}` } : {};
    } catch {
      return {};
    }
  }, [currentUser]);

  const fetchAdminData = useCallback(async () => {
    setLoading(true);
    try {
      const headers = await getAuthHeaders();

      const [apptRes, erRes, dispatchRes] = await Promise.allSettled([
        axios.get(`${API_BASE}/appointments`, { headers }),
        axios.get(`${API_BASE}/er/status`, { headers }),
        axios.get(`${API_BASE}/dispatch`, { headers }),
      ]);

      if (apptRes.status === "fulfilled") {
        const rawList = Array.isArray(apptRes.value.data)
          ? apptRes.value.data
          : Array.isArray(apptRes.value.data?.appointments)
            ? apptRes.value.data.appointments
            : [];
        setAppointments(
          rawList.map((item, i) => normalizeAppointment(item, i)),
        );
      }

      if (erRes.status === "fulfilled") {
        const d = erRes.value.data || {};
        const beds = d.liveErBeds ?? d.availableBeds ?? d.erBeds ?? d.beds ?? 0;
        if (typeof beds === "number") setLiveErBeds(beds);
        if (Array.isArray(d.admittedPatients)) {
          setAdmittedPatients(d.admittedPatients);
        } else if (Array.isArray(d.patients)) {
          setAdmittedPatients(d.patients);
        }
      }

      if (dispatchRes.status === "fulfilled") {
        const d = dispatchRes.value.data;
        const list = Array.isArray(d)
          ? d
          : Array.isArray(d?.dispatches)
            ? d.dispatches
            : Array.isArray(d?.alerts)
              ? d.alerts
              : [];
        setSosAlerts(list);
      }
    } catch (err) {
      console.error("Admin load error:", err);
    } finally {
      setLoading(false);
    }
  }, [getAuthHeaders]);

  useEffect(() => {
    fetchAdminData();
  }, [fetchAdminData]);

  const handleAppointmentStatus = async (appointmentId, nextStatus) => {
    setBusyApptId(appointmentId);
    setFeedback("");
    setErrorMsg("");

    try {
      const headers = await getAuthHeaders();
      await axios.patch(
        `${API_BASE}/appointments/${appointmentId}`,
        { status: nextStatus },
        { headers },
      );

      setAppointments(prev =>
        prev.map(item =>
          item._id === appointmentId ? { ...item, status: nextStatus } : item,
        ),
      );
      setFeedback(
        nextStatus === "CONFIRMED"
          ? "Appointment confirmed. Video call option is now enabled for the patient."
          : "Appointment marked as rejected.",
      );
    } catch (err) {
      setErrorMsg(
        err?.response?.data?.message ||
          "Could not update appointment status. Check backend PATCH /api/appointments/:id.",
      );
    } finally {
      setBusyApptId("");
    }
  };

  const handleAdmitErPatient = async e => {
    e.preventDefault();
    setFeedback("");
    setErrorMsg("");

    if (!patientName.trim()) {
      setErrorMsg("Please enter a patient name.");
      return;
    }

    setSubmittingBed(true);
    try {
      const headers = await getAuthHeaders();
      const payload = {
        patientName: patientName.trim(),
        email: registeredEmail.trim(),
        bedUnit: bedUnit.trim() || "ER-01",
        severity,
      };

      const res = await axios.post(`${API_BASE}/er/admit`, payload, {
        headers,
      });

      const createdPatient = res.data?.patient || {
        _id: `er-${Date.now()}`,
        ...payload,
      };
      setAdmittedPatients(prev => [createdPatient, ...prev]);
      if (typeof res.data?.liveErBeds === "number") {
        setLiveErBeds(res.data.liveErBeds);
      }
      setPatientName("");
      setRegisteredEmail("");
      setBedUnit("");
      setFeedback(`Admitted ${payload.patientName} to ${payload.bedUnit}.`);
    } catch (err) {
      setErrorMsg(
        err?.response?.data?.message || "Failed to admit ER patient.",
      );
    } finally {
      setSubmittingBed(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link
            to="/dashboard"
            className="text-xs font-semibold text-blue-600 hover:underline inline-block mb-1"
          >
            &larr; Back to Dashboard
          </Link>
          <h1 className="text-3xl font-extrabold text-slate-900">
            Hospital Ops & Consultation Approvals
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Live ER Beds:{" "}
            <strong className="text-slate-900">{liveErBeds}</strong> • Pending
            Consultations:{" "}
            <strong className="text-slate-900">
              {appointments.filter(a => a.status === "PENDING").length}
            </strong>
          </p>
        </div>

        <button
          type="button"
          onClick={fetchAdminData}
          className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer self-start sm:self-center"
        >
          Refresh Queue
        </button>
      </div>

      {feedback && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
          {feedback}
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
          {errorMsg}
        </div>
      )}

      {sosAlerts.length === 0 && (
        <div className="p-4 rounded-2xl bg-red-50/70 border border-red-200 text-red-700 text-xs font-semibold text-center">
          No emergency SOS alerts active currently.
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleAdmitErPatient}
          className="lg:col-span-5 bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4"
        >
          <div>
            <h2 className="text-xl font-extrabold text-slate-900">
              Admit ER Patient
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Allocates a bed and broadcasts live capacity.
            </p>
          </div>

          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
              Patient Name
            </label>
            <input
              type="text"
              value={patientName}
              onChange={e => setPatientName(e.target.value)}
              placeholder="e.g. Jordan Miller"
              className="w-full p-3 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          <div>
            <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
              Registered Email (Optional)
            </label>
            <input
              type="email"
              value={registeredEmail}
              onChange={e => setRegisteredEmail(e.target.value)}
              placeholder="Connects Medical ID automatically"
              className="w-full p-3 rounded-xl border border-slate-200 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
                Bed Unit
              </label>
              <input
                type="text"
                value={bedUnit}
                onChange={e => setBedUnit(e.target.value)}
                placeholder="e.g. ER-04"
                className="w-full p-3 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">
                Severity
              </label>
              <select
                value={severity}
                onChange={e => setSeverity(e.target.value)}
                className="w-full p-3 rounded-xl border border-slate-200 bg-white text-sm"
              >
                <option value="Urgent">Urgent</option>
                <option value="Critical">Critical</option>
                <option value="Stable">Stable</option>
              </select>
            </div>
          </div>

          <button
            type="submit"
            disabled={submittingBed}
            className="w-full py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm transition cursor-pointer disabled:opacity-50"
          >
            {submittingBed ? "Admitting..." : "Admit & Reserve Bed"}
          </button>
        </form>

        <div className="lg:col-span-7 bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
          <h2 className="text-xl font-extrabold text-slate-900">
            Currently Admitted in ER
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Live roster of patients occupying emergency beds.
          </p>

          {admittedPatients.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              No active patients admitted to emergency beds.
            </div>
          ) : (
            <div className="space-y-2.5">
              {admittedPatients.map((pt, idx) => (
                <div
                  key={pt._id || idx}
                  className="p-3.5 rounded-2xl border border-slate-200 flex items-center justify-between gap-2"
                >
                  <div>
                    <p className="font-bold text-sm text-slate-900">
                      {pt.patientName || pt.name || "Patient"}
                    </p>
                    <p className="text-xs text-slate-500">
                      Bed: {pt.bedUnit || "ER"} • Severity:{" "}
                      {pt.severity || "Urgent"}
                    </p>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-red-50 text-red-700 border border-red-200">
                    Admitted
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
        <div className="mb-4">
          <h2 className="text-xl font-extrabold text-slate-900">
            Specialist Consultation Queue
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Incoming appointment bookings from patients. Confirm to enable video
            consultation.
          </p>
        </div>

        {loading ? (
          <p className="text-xs text-slate-500 py-6 text-center">
            Loading consultation queue...
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-400">
                  <th className="py-3 pr-4">Doctor</th>
                  <th className="py-3 px-4">Date & Slot</th>
                  <th className="py-3 px-4">Clinical Reason</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 pl-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {appointments.map(appt => {
                  const isPending = appt.status === "PENDING";
                  const isBusy = busyApptId === appt._id;
                  return (
                    <tr key={appt._id}>
                      <td className="py-3.5 pr-4 align-top">
                        <div className="font-bold text-slate-900">
                          {appt.doctorName}
                        </div>
                        {appt.specialty && (
                          <div className="text-xs text-slate-500">
                            {appt.specialty}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 align-top text-xs text-slate-700">
                        <div>{appt.date}</div>
                        <div className="text-slate-400">{appt.timeSlot}</div>
                      </td>
                      <td className="py-3.5 px-4 align-top text-xs text-slate-700">
                        {appt.symptoms}
                      </td>
                      <td className="py-3.5 px-4 align-top">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase border ${getStatusBadgeClass(
                            appt.status,
                          )}`}
                        >
                          {appt.status}
                        </span>
                      </td>
                      <td className="py-3.5 pl-4 align-top text-right">
                        {isPending ? (
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleAppointmentStatus(appt._id, "CONFIRMED")
                              }
                              className="px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                            >
                              {isBusy ? "Saving..." : "Confirm"}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                handleAppointmentStatus(appt._id, "REJECTED")
                              }
                              className="px-3 py-1 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold cursor-pointer disabled:opacity-50"
                            >
                              Reject
                            </button>
                          </div>
                        ) : appt.status === "COMPLETED" ? (
                          <span className="text-xs font-semibold text-emerald-700">
                            Rx Issued
                          </span>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
