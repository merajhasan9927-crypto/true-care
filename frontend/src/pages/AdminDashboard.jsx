import { useState, useEffect, useCallback, useMemo } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { io } from "socket.io-client";
import { useAuth } from "../context/AuthContext";

const SOCKET_URL = "https://true-care-i4or.onrender.com";
const API_BASE = `${SOCKET_URL}/api`;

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

const FLEET_UNITS = [
  { id: "AMB-01", zone: "Dhaka Central / ER-A" },
  { id: "AMB-02", zone: "Shyampur / South Sector" },
  { id: "AMB-03", zone: "Trauma & ICU Transfer" },
];

export default function AdminDashboard() {
  const { currentUser } = useAuth();

  const [appointments, setAppointments] = useState([]);
  const [sosAlerts, setSosAlerts] = useState([]);
  const [unitDrafts, setUnitDrafts] = useState({});

  const [loading, setLoading] = useState(true);
  const [busyApptId, setBusyApptId] = useState("");
  const [busySosId, setBusySosId] = useState("");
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

      const [apptRes, dispatchRes] = await Promise.allSettled([
        axios.get(`${API_BASE}/appointments`, { headers }),
        axios.get(`${API_BASE}/dispatch/active`, { headers }),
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

      if (dispatchRes.status === "fulfilled") {
        const list = dispatchRes.value.data?.dispatches || [];
        setSosAlerts(Array.isArray(list) ? list : []);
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

  // Live Socket.IO queue updates
  useEffect(() => {
    const socket = io(SOCKET_URL, {
      transports: ["websocket", "polling"],
    });

    socket.on("dispatch_updated", payload => {
      const dispatch = payload?.dispatch;
      if (!dispatch?._id) return;

      if (
        payload.action === "resolved" ||
        ["resolved", "cancelled"].includes(dispatch.status)
      ) {
        setSosAlerts(prev => prev.filter(a => a._id !== dispatch._id));
        return;
      }

      setSosAlerts(prev => {
        const exists = prev.some(a => a._id === dispatch._id);
        if (exists) {
          return prev.map(a => (a._id === dispatch._id ? dispatch : a));
        }
        return [dispatch, ...prev];
      });
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  const fleet = useMemo(() => {
    const busyUnits = new Set(
      sosAlerts
        .filter(
          a => a.ambulanceUnit && !["resolved", "cancelled"].includes(a.status),
        )
        .map(a => a.ambulanceUnit),
    );
    return FLEET_UNITS.map(unit => ({
      ...unit,
      status: busyUnits.has(unit.id) ? "En Route" : "Available",
    }));
  }, [sosAlerts]);

  const getTakenUnitsForAlert = useCallback(
    alertId => {
      const taken = new Set();
      sosAlerts.forEach(alert => {
        if (
          alert._id !== alertId &&
          alert.ambulanceUnit &&
          !["resolved", "cancelled"].includes(alert.status)
        ) {
          taken.add(alert.ambulanceUnit);
        }
      });
      return taken;
    },
    [sosAlerts],
  );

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

  const handleDeployUnit = async (alertId, chosenUnit) => {
    const takenUnits = getTakenUnitsForAlert(alertId);
    if (takenUnits.has(chosenUnit)) {
      setErrorMsg(
        `${chosenUnit} is already assigned to another active SOS request.`,
      );
      return;
    }

    setBusySosId(alertId);
    setFeedback("");
    setErrorMsg("");

    try {
      const headers = await getAuthHeaders();
      const res = await axios.patch(
        `${API_BASE}/dispatch/${alertId}/deploy`,
        {
          ambulanceUnit: chosenUnit,
          eta: "10-12 mins",
          status: "en-route",
        },
        { headers },
      );

      const updated = res.data?.dispatch;
      if (updated) {
        setSosAlerts(prev => prev.map(a => (a._id === alertId ? updated : a)));
      }
      setFeedback(`Ambulance ${chosenUnit} deployed and tracking live.`);
    } catch (err) {
      setErrorMsg(
        err?.response?.data?.message || "Failed to deploy ambulance unit.",
      );
    } finally {
      setBusySosId("");
    }
  };

  const handleResolveSos = async alertId => {
    setBusySosId(alertId);
    setFeedback("");
    setErrorMsg("");

    try {
      const headers = await getAuthHeaders();
      await axios.patch(
        `${API_BASE}/dispatch/${alertId}/resolve`,
        { status: "resolved" },
        { headers },
      );

      setSosAlerts(prev => prev.filter(a => a._id !== alertId));
      setFeedback("SOS alert marked as resolved.");
    } catch (err) {
      setErrorMsg(
        err?.response?.data?.message || "Failed to resolve SOS alert.",
      );
    } finally {
      setBusySosId("");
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
            Active SOS:{" "}
            <strong className="text-red-600">{sosAlerts.length}</strong> •
            Pending Consultations:{" "}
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
        <div className="lg:col-span-5 bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4">
          <div>
            <h2 className="text-xl font-extrabold text-slate-900">
              Emergency SOS Dispatch Queue
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Live patient SOS requests. Assign an available ambulance or
              resolve alerts.
            </p>
          </div>

          {sosAlerts.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-400">
              No incoming SOS requests to dispatch.
            </div>
          ) : (
            <div className="space-y-3 max-h-96 overflow-y-auto pr-1">
              {sosAlerts.map(alert => {
                const isBusy = busySosId === alert._id;
                const takenUnits = getTakenUnitsForAlert(alert._id);
                const firstAvailable =
                  FLEET_UNITS.find(u => !takenUnits.has(u.id))?.id || "";
                const selectedUnit =
                  unitDrafts[alert._id] &&
                  !takenUnits.has(unitDrafts[alert._id])
                    ? unitDrafts[alert._id]
                    : alert.ambulanceUnit &&
                        !takenUnits.has(alert.ambulanceUnit)
                      ? alert.ambulanceUnit
                      : firstAvailable;
                const noUnitsFree = !selectedUnit;

                return (
                  <div
                    key={alert._id}
                    className="p-3.5 rounded-2xl border border-red-200 bg-red-50/40 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-sm text-slate-900">
                          {alert.patientName || "Emergency Patient"}
                        </p>
                        <p className="text-[11px] text-slate-600">
                          Blood:{" "}
                          <strong>{alert.bloodGroup || "Unknown"}</strong> •
                          Tel: {alert.patientPhone || "N/A"}
                        </p>
                        {Array.isArray(alert.allergies) &&
                          alert.allergies.length > 0 && (
                            <p className="text-[11px] text-red-700 font-semibold">
                              Allergies: {alert.allergies.join(", ")}
                            </p>
                          )}
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase bg-red-100 text-red-700 border border-red-200 shrink-0">
                        {alert.ambulanceUnit || alert.status}
                      </span>
                    </div>

                    <p className="text-xs text-slate-700">
                      {alert.emergencyNote}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      GPS: {Number(alert.lat).toFixed(4)},{" "}
                      {Number(alert.lng).toFixed(4)} • ETA: {alert.eta}
                    </p>

                    <div className="flex items-center gap-2">
                      <select
                        value={selectedUnit}
                        disabled={noUnitsFree}
                        onChange={e =>
                          setUnitDrafts(prev => ({
                            ...prev,
                            [alert._id]: e.target.value,
                          }))
                        }
                        className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold disabled:opacity-50"
                      >
                        {noUnitsFree ? (
                          <option value="">No units free</option>
                        ) : (
                          FLEET_UNITS.map(u => {
                            const isTaken = takenUnits.has(u.id);
                            return (
                              <option
                                key={u.id}
                                value={u.id}
                                disabled={isTaken}
                              >
                                {u.id} {isTaken ? "(Busy)" : ""}
                              </option>
                            );
                          })
                        )}
                      </select>

                      <button
                        type="button"
                        disabled={isBusy || noUnitsFree}
                        onClick={() =>
                          handleDeployUnit(alert._id, selectedUnit)
                        }
                        className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        {isBusy ? "Saving..." : "Assign Unit"}
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleResolveSos(alert._id)}
                        className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        Resolve
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-7 bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
          <h2 className="text-xl font-extrabold text-slate-900">
            Ambulance Fleet & Status Board
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 mb-4">
            Live response unit availability synced with active dispatches.
          </p>

          <div className="space-y-2.5">
            {fleet.map(unit => (
              <div
                key={unit.id}
                className="p-3.5 rounded-2xl border border-slate-200 flex items-center justify-between gap-2"
              >
                <div>
                  <p className="font-bold text-sm text-slate-900">{unit.id}</p>
                  <p className="text-xs text-slate-500">Zone: {unit.zone}</p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                    unit.status === "Available"
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-red-50 text-red-700 border-red-200"
                  }`}
                >
                  {unit.status}
                </span>
              </div>
            ))}
          </div>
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
