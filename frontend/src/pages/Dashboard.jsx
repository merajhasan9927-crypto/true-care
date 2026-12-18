import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { useAuth } from "../context/AuthContext";

function buildRoleIdentifier(role, userObj, currentUser) {
  const normalizedRole = String(role || "patient").toLowerCase();
  const prefix =
    normalizedRole === "admin"
      ? "ADM"
      : normalizedRole === "doctor"
        ? "DOC"
        : "MED";

  const explicitId =
    userObj?.staffId ||
    userObj?.doctorId ||
    userObj?.adminId ||
    userObj?.medicalId;

  if (explicitId) {
    return String(explicitId).toUpperCase();
  }

  const seed = String(
    userObj?._id ||
      userObj?.id ||
      currentUser?.uid ||
      currentUser?.email ||
      "USER",
  );

  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 1000000;
  }

  return `${prefix}-${String(Math.abs(hash)).padStart(6, "0")}`;
}

export default function Dashboard() {
  const { currentUser, dbUser, setDbUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [appointments, setAppointments] = useState([]);
  const [activeSOS, setActiveSOS] = useState(null);
  const [ehrSummary, setEhrSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  const activeRole = String(
    dbUser?.role || profile?.role || "patient",
  ).toLowerCase();

  useEffect(() => {
    let isMounted = true;

    const fetchDashboardData = async () => {
      if (!currentUser) return;
      try {
        const token = await currentUser.getIdToken();
        const headers = { Authorization: `Bearer ${token}` };

        const apptEndpoint =
          activeRole === "doctor"
            ? "https://true-care-i4or.onrender.com/api/appointments/doctor/queue"
            : activeRole === "admin"
              ? "https://true-care-i4or.onrender.com/api/appointments/all"
              : "https://true-care-i4or.onrender.com/api/appointments/my";

        const [profRes, appRes, sosRes, ehrRes] = await Promise.allSettled([
          axios.get("https://true-care-i4or.onrender.com/api/auth/profile", {
            headers,
          }),
          axios.get(apptEndpoint, { headers }),
          activeRole === "patient"
            ? axios.get(
                "https://true-care-i4or.onrender.com/api/dispatch/my-active",
                { headers },
              )
            : Promise.resolve({ data: { dispatch: null } }),
          activeRole === "patient"
            ? axios.get(
                "https://true-care-i4or.onrender.com/api/ehr/my-records",
                { headers },
              )
            : Promise.resolve({ data: { summary: null } }),
        ]);

        if (!isMounted) return;

        if (profRes.status === "fulfilled" && profRes.value.data?.user) {
          const freshUser = profRes.value.data.user;
          setProfile(freshUser);
          if (typeof setDbUser === "function") {
            setDbUser(freshUser);
          }
        }
        if (appRes.status === "fulfilled") {
          const list =
            appRes.value.data?.appointments || appRes.value.data || [];
          setAppointments(Array.isArray(list) ? list : []);
        }
        if (sosRes.status === "fulfilled") {
          setActiveSOS(sosRes.value.data?.dispatch || null);
        }
        if (ehrRes.status === "fulfilled") {
          setEhrSummary(ehrRes.value.data?.summary || null);
        }
      } catch (err) {
        console.error("Dashboard telemetry error:", err);
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchDashboardData();

    return () => {
      isMounted = false;
    };
  }, [currentUser, activeRole, setDbUser]);

  // Always prefer the freshest user object between AuthContext and fetched profile
  const mergedUser = {
    ...(profile || {}),
    ...(dbUser || {}),
  };

  const displayName =
    mergedUser?.name ||
    currentUser?.displayName ||
    currentUser?.email?.split("@")[0] ||
    "User";

  const bloodGroup = mergedUser?.bloodGroup || "Unknown";
  const allergyCount = Array.isArray(mergedUser?.allergies)
    ? mergedUser.allergies.length
    : 0;

  const idLabel =
    activeRole === "admin"
      ? "Admin ID"
      : activeRole === "doctor"
        ? "Doctor ID"
        : "Medical ID";
  const dynamicId = buildRoleIdentifier(activeRole, mergedUser, currentUser);

  const completedCount = appointments.filter(
    a => String(a?.status || "").toUpperCase() === "COMPLETED",
  ).length;
  const confirmedCount = appointments.filter(a =>
    ["CONFIRMED", "APPROVED", "SCHEDULED"].includes(
      String(a?.status || "").toUpperCase(),
    ),
  ).length;
  const pendingCount = appointments.filter(
    a => String(a?.status || "").toUpperCase() === "PENDING",
  ).length;

  const patientModules = [
    {
      title: "AI Symptom Triage",
      badge: "Gemini AI",
      badgeColor: "bg-blue-100 text-blue-700",
      desc: "Analyze acute symptoms for instant urgency categorization and specialist advice.",
      path: "/diagnosis",
      cta: "Start AI Check",
    },
    {
      title: "Emergency ER & SOS Map",
      badge: "Live GPS",
      badgeColor: "bg-red-100 text-red-700",
      desc: "View real-time hospital ER bed capacities or trigger an immediate 911 ambulance.",
      path: "/emergency",
      cta: "Open Emergency Radar",
    },
    {
      title: "Doctor Consultations",
      badge: "Outpatient",
      badgeColor: "bg-emerald-100 text-emerald-800",
      desc: "Schedule specialist visits and download digitally signed prescriptions (Rx).",
      path: "/appointments",
      cta: "Book or View Visits",
    },
    {
      title: "Unified Health Records",
      badge: "EHR Timeline",
      badgeColor: "bg-purple-100 text-purple-700",
      desc: "Chronological medical chart of all AI assessments, ER stays, and medications.",
      path: "/records",
      cta: "Open Medical Chart",
    },
    {
      title: "Emergency Medical ID",
      badge: "ICE Profile",
      badgeColor: "bg-amber-100 text-amber-800",
      desc: "Configure blood group, critical allergies, chronic conditions, and emergency contacts.",
      path: "/profile",
      cta: "Update Medical ID",
    },
    {
      title: "Payments & AI Pass",
      badge: "Billing",
      badgeColor: "bg-slate-200 text-slate-800",
      desc: "Manage your AI Diagnosis Unlimited Pass and review past payment receipts.",
      path: "/payments",
      cta: "Open Payments",
    },
  ];

  const doctorModules = [
    {
      title: "Doctor Clinical Portal",
      badge: "Telemedicine",
      badgeColor: "bg-blue-100 text-blue-700",
      desc: "Review confirmed consultations, join live Jitsi video calls, and issue digital prescriptions (Rx).",
      path: "/doctor",
      cta: "Open Doctor Portal",
    },
    {
      title: "Doctor ID & Profile",
      badge: dynamicId,
      badgeColor: "bg-amber-100 text-amber-800",
      desc: "Update your clinician profile, blood group, contact details, and emergency ICE information.",
      path: "/profile",
      cta: "Manage Doctor ID",
    },
  ];

  const adminModules = [
    {
      title: "Hospital Operations Portal",
      badge: "Hospital Ops",
      badgeColor: "bg-purple-100 text-purple-700",
      desc: "Manage live ER bed counts, admit/discharge patients, approve appointments, and dispatch ambulances.",
      path: "/admin",
      cta: "Launch Hospital Ops",
    },
    {
      title: "Emergency ER & SOS Map",
      badge: "Live GPS",
      badgeColor: "bg-red-100 text-red-700",
      desc: "Monitor nearby hospital ER capacities and live emergency dispatch coordinates.",
      path: "/emergency",
      cta: "Open Emergency Radar",
    },
    {
      title: "Admin ID & Profile",
      badge: dynamicId,
      badgeColor: "bg-amber-100 text-amber-800",
      desc: "Manage your administrator identity, blood group, and emergency contact details.",
      path: "/profile",
      cta: "Manage Admin ID",
    },
  ];

  const visibleModules =
    activeRole === "doctor"
      ? doctorModules
      : activeRole === "admin"
        ? adminModules
        : patientModules;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
      {/* Active SOS Alert Banner (Patient) */}
      {activeRole === "patient" && activeSOS && (
        <div className="mb-6 p-5 rounded-2xl bg-linear-to-r from-red-600 to-rose-700 text-white shadow-md flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <span className="px-2.5 py-0.5 rounded text-[10px] font-black uppercase bg-white/20 tracking-wider">
              Active SOS Dispatch • {activeSOS.status}
            </span>
            <h3 className="text-lg font-extrabold mt-1">
              Ambulance {activeSOS.ambulanceUnit || "Dispatched"} — ETA:{" "}
              {activeSOS.eta}
            </h3>
            <p className="text-xs text-red-100">
              Note: "{activeSOS.emergencyNote}"
            </p>
          </div>
          <Link
            to="/emergency"
            className="px-4 py-2 bg-white text-red-700 font-extrabold rounded-xl text-xs uppercase tracking-wider shadow-sm hover:bg-red-50 transition"
          >
            Track Live Map &rarr;
          </Link>
        </div>
      )}

      {/* Top Welcome Bar */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-slate-200 shadow-sm mb-8 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-2.5 mb-2 flex-wrap">
            <span className="px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider bg-emerald-50 text-[#1B5E4A] border border-emerald-200">
              {activeRole} Portal
            </span>
            <span className="px-2.5 py-1 rounded-full text-[11px] font-mono font-bold bg-slate-100 text-slate-700 border border-slate-200">
              {idLabel}: {dynamicId}
            </span>
            <span className="text-xs text-slate-400">{currentUser?.email}</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-slate-800 tracking-tight">
            Welcome back, {displayName}
          </h1>
          <p className="text-slate-600 text-sm mt-1">
            {activeRole === "doctor"
              ? "Manage confirmed patient consultations, video visits, and signed digital prescriptions."
              : activeRole === "admin"
                ? "Monitor hospital ER capacity, approve appointments, and coordinate emergency operations."
                : "Your clinical intelligence, emergency response tools, and health records are synced in real time."}
          </p>
        </div>
      </div>

      {/* Live Clinical Telemetry Metrics */}
      {activeRole === "patient" ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <span className="text-xs font-bold uppercase text-slate-400">
              Blood Group
            </span>
            <p className="text-2xl font-black text-red-600 mt-1">
              {loading && !dbUser?.bloodGroup ? "..." : bloodGroup}
            </p>
            <Link
              to="/profile"
              className="text-[11px] font-semibold text-blue-600 hover:underline"
            >
              {allergyCount > 0
                ? `${allergyCount} Allergy Alert(s)`
                : "Edit Medical ID →"}
            </Link>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <span className="text-xs font-bold uppercase text-slate-400">
              Consultations
            </span>
            <p className="text-2xl font-black text-slate-800 mt-1">
              {loading ? "..." : appointments.length}
            </p>
            <Link
              to="/appointments"
              className="text-[11px] font-semibold text-blue-600 hover:underline"
            >
              {completedCount} Digital Rx Issued →
            </Link>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <span className="text-xs font-bold uppercase text-slate-400">
              AI Symptom Checks
            </span>
            <p className="text-2xl font-black text-blue-600 mt-1">
              {loading ? "..." : (ehrSummary?.totalDiagnoses ?? 0)}
            </p>
            <Link
              to="/diagnosis"
              className="text-[11px] font-semibold text-blue-600 hover:underline"
            >
              Run New Triage →
            </Link>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <span className="text-xs font-bold uppercase text-slate-400">
              Total EHR Events
            </span>
            <p className="text-2xl font-black text-emerald-600 mt-1">
              {loading ? "..." : (ehrSummary?.totalEvents ?? 0)}
            </p>
            <Link
              to="/records"
              className="text-[11px] font-semibold text-blue-600 hover:underline"
            >
              View Full Timeline →
            </Link>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <span className="text-xs font-bold uppercase text-slate-400">
              Blood Group
            </span>
            <p className="text-2xl font-black text-red-600 mt-1">
              {loading && !dbUser?.bloodGroup ? "..." : bloodGroup}
            </p>
            <Link
              to="/profile"
              className="text-[11px] font-semibold text-blue-600 hover:underline"
            >
              Edit {idLabel} →
            </Link>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <span className="text-xs font-bold uppercase text-slate-400">
              {activeRole === "doctor"
                ? "Confirmed Visits"
                : "Pending Approvals"}
            </span>
            <p className="text-2xl font-black text-amber-600 mt-1">
              {loading
                ? "..."
                : activeRole === "doctor"
                  ? confirmedCount
                  : pendingCount}
            </p>
            <Link
              to={activeRole === "doctor" ? "/doctor" : "/admin"}
              className="text-[11px] font-semibold text-blue-600 hover:underline"
            >
              {activeRole === "doctor" ? "Open Portal →" : "Review Queue →"}
            </Link>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <span className="text-xs font-bold uppercase text-slate-400">
              Completed / Rx
            </span>
            <p className="text-2xl font-black text-emerald-600 mt-1">
              {loading ? "..." : completedCount}
            </p>
            <Link
              to={activeRole === "doctor" ? "/doctor" : "/admin"}
              className="text-[11px] font-semibold text-blue-600 hover:underline"
            >
              View Records →
            </Link>
          </div>

          <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
            <span className="text-xs font-bold uppercase text-slate-400">
              Total Queue
            </span>
            <p className="text-2xl font-black text-slate-800 mt-1">
              {loading ? "..." : appointments.length}
            </p>
            <Link
              to={activeRole === "doctor" ? "/doctor" : "/admin"}
              className="text-[11px] font-semibold text-blue-600 hover:underline"
            >
              Manage Visits →
            </Link>
          </div>
        </div>
      )}

      {/* Module Cards */}
      <h2 className="text-lg font-extrabold text-slate-800 mb-4">
        {activeRole === "doctor"
          ? "Clinician Modules"
          : activeRole === "admin"
            ? "Hospital Operations Modules"
            : "Clinical & Emergency Modules"}
      </h2>
      <div
        className={`grid grid-cols-1 md:grid-cols-2 ${
          activeRole === "doctor" ? "lg:grid-cols-2" : "lg:grid-cols-3"
        } gap-6`}
      >
        {visibleModules.map((mod, i) => (
          <Link
            key={i}
            to={mod.path}
            className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm hover:shadow-md hover:border-slate-300 transition flex flex-col justify-between group"
          >
            <div>
              <div className="flex items-center justify-between mb-4">
                <span
                  className={`px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider ${mod.badgeColor}`}
                >
                  {mod.badge}
                </span>
              </div>
              <h3 className="text-lg font-bold text-slate-800 mb-1.5 group-hover:text-[#1B5E4A] transition">
                {mod.title}
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed">
                {mod.desc}
              </p>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-[#1B5E4A]">
              <span>{mod.cta}</span>
              <span className="group-hover:translate-x-1 transition-transform">
                &rarr;
              </span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
