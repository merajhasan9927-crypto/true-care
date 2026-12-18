import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { useAuth } from "../context/AuthContext";

const BLOOD_GROUPS = [
  "Unknown",
  "A+",
  "A-",
  "B+",
  "B-",
  "AB+",
  "AB-",
  "O+",
  "O-",
];

function buildRoleIdentifier(role, dbUser, currentUser) {
  const normalizedRole = String(role || "patient").toLowerCase();
  const prefix =
    normalizedRole === "admin"
      ? "ADM"
      : normalizedRole === "doctor"
        ? "DOC"
        : "MED";

  const explicitId =
    dbUser?.staffId || dbUser?.doctorId || dbUser?.adminId || dbUser?.medicalId;

  if (explicitId) {
    return String(explicitId).toUpperCase();
  }

  const seed = String(
    dbUser?._id ||
      dbUser?.id ||
      currentUser?.uid ||
      currentUser?.email ||
      "USER",
  );

  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 1000000;
  }

  const code = String(Math.abs(hash)).padStart(6, "0");
  return `${prefix}-${code}`;
}

export default function Profile() {
  const { currentUser, dbUser, setDbUser } = useAuth();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [verifyingCode, setVerifyingCode] = useState(false);
  const [accessCode, setAccessCode] = useState("");
  const [showAccessCode, setShowAccessCode] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [message, setMessage] = useState({ type: "", text: "" });

  const [formData, setFormData] = useState({
    name: "",
    phone: "",
    bloodGroup: "Unknown",
    allergies: "",
    chronicConditions: "",
    contactName: "",
    contactRelation: "",
    contactPhone: "",
  });

  useEffect(() => {
    let isMounted = true;

    const loadProfile = async () => {
      if (!currentUser) return;

      try {
        const token = await currentUser.getIdToken();
        const res = await axios.get(
          "https://true-care-i4or.onrender.com/api/auth/profile",
          {
            headers: { Authorization: `Bearer ${token}` },
          },
        );
        const u = res.data.user;
        if (u && isMounted) {
          setFormData({
            name: u.name || "",
            phone: u.phone || "",
            bloodGroup: u.bloodGroup || "Unknown",
            allergies: Array.isArray(u.allergies) ? u.allergies.join(", ") : "",
            chronicConditions: Array.isArray(u.chronicConditions)
              ? u.chronicConditions.join(", ")
              : "",
            contactName: u.emergencyContact?.name || "",
            contactRelation: u.emergencyContact?.relation || "",
            contactPhone: u.emergencyContact?.phone || "",
          });
        }
      } catch (err) {
        console.error("Failed to load profile:", err);
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    loadProfile();

    return () => {
      isMounted = false;
    };
  }, [currentUser]);

  const activeRole = String(dbUser?.role || "patient").toLowerCase();
  const isPatient = activeRole === "patient";

  const idTitle =
    activeRole === "admin"
      ? "Admin ID"
      : activeRole === "doctor"
        ? "Doctor ID"
        : "Medical ID";
  const dynamicId = buildRoleIdentifier(activeRole, dbUser, currentUser);

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(dynamicId);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 1800);
    } catch (err) {
      console.error("Failed to copy ID:", err);
    }
  };

  const handleSubmit = async e => {
    e.preventDefault();
    setSaving(true);
    setMessage({ type: "", text: "" });

    try {
      const token = await currentUser.getIdToken();
      const payload = {
        name: formData.name,
        phone: formData.phone,
        bloodGroup: formData.bloodGroup,
        allergies: isPatient ? formData.allergies : "",
        chronicConditions: isPatient ? formData.chronicConditions : "",
        emergencyContact: {
          name: formData.contactName,
          relation: formData.contactRelation,
          phone: formData.contactPhone,
        },
      };

      const res = await axios.put(
        "https://true-care-i4or.onrender.com/api/auth/profile",
        payload,
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );

      if (res.data?.user) {
        setDbUser(res.data.user);
      }

      setMessage({
        type: "success",
        text: `${idTitle} updated successfully!`,
      });
    } catch (err) {
      setMessage({
        type: "error",
        text:
          err.response?.data?.message ||
          `Failed to save ${idTitle}. Please try again.`,
      });
      console.error("Backend profile save error:", err.message);
    } finally {
      setSaving(false);
    }
  };

  // Verify Staff Access Code for Google Sign-In or existing Patient accounts
  const handleVerifyAccessCode = async e => {
    e.preventDefault();
    if (!accessCode.trim()) return;

    setVerifyingCode(true);
    setMessage({ type: "", text: "" });

    try {
      const token = await currentUser.getIdToken(true);
      const res = await axios.put(
        "https://true-care-i4or.onrender.com/api/auth/profile",
        { accessCode: accessCode.trim() },
        { headers: { Authorization: `Bearer ${token}` } },
      );

      const updatedUser = res.data?.user;
      if (updatedUser && updatedUser.role !== "patient") {
        setDbUser(updatedUser);
        setAccessCode("");
        setMessage({
          type: "success",
          text: `Access code verified! Your account role is now ${updatedUser.role.toUpperCase()}.`,
        });
      } else {
        setMessage({
          type: "error",
          text: "Invalid Staff Access Code. Your role remains Patient.",
        });
      }
    } catch (err) {
      setMessage({
        type: "error",
        text:
          err.response?.data?.message ||
          "Server verification error. Please try again.",
      });
      console.error("Access code verification error:", err.message);
    } finally {
      setVerifyingCode(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <Link
        to="/dashboard"
        className="text-blue-600 hover:underline mb-4 inline-block font-semibold text-sm"
      >
        &larr; Back to Dashboard
      </Link>

      <div className="mb-8">
        <h1 className="text-3xl font-extrabold text-slate-800">{idTitle}</h1>
        <p className="text-slate-600 text-sm">
          {activeRole === "admin"
            ? "Hospital operations administrator identity and emergency contact profile."
            : activeRole === "doctor"
              ? "Verified clinician identity, credential reference, and emergency profile."
              : "Keep your critical medical identifiers updated for emergency responders and ambulance dispatch teams."}
        </p>
      </div>

      {loading ? (
        <p className="text-slate-500">Loading your {idTitle}...</p>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column: Live Role ID Card + Staff Access Verification */}
          <div className="space-y-6">
            <div className="bg-linear-to-br from-slate-900 to-slate-800 text-white p-6 rounded-3xl shadow-lg border border-slate-700">
              <div className="flex justify-between items-center border-b border-slate-700 pb-4 mb-4">
                <div>
                  <span className="text-[10px] font-black uppercase tracking-widest text-red-400 block">
                    {idTitle}
                  </span>
                  <h3 className="text-lg font-extrabold mt-0.5">
                    {formData.name || currentUser?.email?.split("@")[0]}
                  </h3>
                </div>
                <span className="w-9 h-9 rounded-xl bg-red-600 text-white font-black flex items-center justify-center text-lg">
                  +
                </span>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex justify-between items-center py-1.5 border-b border-slate-700/60 gap-2">
                  <span className="text-slate-400">{idTitle} Number</span>
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-extrabold text-amber-300">
                      {dynamicId}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyId}
                      className="px-2 py-0.5 rounded bg-slate-700 hover:bg-slate-600 text-[10px] font-bold text-white cursor-pointer"
                    >
                      {copiedId ? "Copied" : "Copy"}
                    </button>
                  </div>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-700/60">
                  <span className="text-slate-400">System Role</span>
                  <span className="font-bold uppercase text-emerald-400">
                    {activeRole}
                  </span>
                </div>
                <div className="flex justify-between py-1.5 border-b border-slate-700/60">
                  <span className="text-slate-400">Blood Group</span>
                  <span className="font-extrabold text-red-400 text-sm">
                    {formData.bloodGroup}
                  </span>
                </div>
                {isPatient && (
                  <>
                    <div className="py-1.5 border-b border-slate-700/60">
                      <span className="text-slate-400 block mb-1">
                        Known Allergies
                      </span>
                      <span className="font-semibold text-slate-200">
                        {formData.allergies || "None reported"}
                      </span>
                    </div>
                    <div className="py-1.5 border-b border-slate-700/60">
                      <span className="text-slate-400 block mb-1">
                        Chronic Conditions
                      </span>
                      <span className="font-semibold text-slate-200">
                        {formData.chronicConditions || "None reported"}
                      </span>
                    </div>
                  </>
                )}
                <div className="pt-2">
                  <span className="text-slate-400 block mb-1">
                    In Case of Emergency (ICE)
                  </span>
                  <p className="font-bold text-white">
                    {formData.contactName || "Not configured"}{" "}
                    {formData.contactRelation &&
                      `(${formData.contactRelation})`}
                  </p>
                  <p className="text-slate-300">{formData.contactPhone}</p>
                </div>
              </div>
            </div>

            {/* Staff Access Code Verification Card (For Google Sign-In / Existing Accounts) */}
            {isPatient && (
              <form
                onSubmit={handleVerifyAccessCode}
                className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm space-y-3"
              >
                <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                  Hospital Staff Verification
                </span>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Signed in with Google as a Doctor or Hospital Admin? Enter
                  your staff access code below to unlock clinical operations.
                </p>
                <div className="relative">
                  <input
                    type={showAccessCode ? "text" : "password"}
                    value={accessCode}
                    onChange={e => setAccessCode(e.target.value)}
                    placeholder="Enter Doctor or Admin code"
                    className="w-full p-2.5 pr-14 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 focus:ring-2 focus:ring-[#1B5E4A] outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAccessCode(prev => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {showAccessCode ? "Hide" : "Show"}
                  </button>
                </div>
                <button
                  type="submit"
                  disabled={verifyingCode || !accessCode.trim()}
                  className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs transition cursor-pointer disabled:opacity-50"
                >
                  {verifyingCode ? "Verifying..." : "Verify Staff Code"}
                </button>
              </form>
            )}
          </div>

          {/* Right Column: Edit Form */}
          <div className="lg:col-span-2 bg-white p-6 sm:p-8 rounded-3xl border border-slate-200 shadow-sm">
            {message.text && (
              <div
                className={`p-3.5 rounded-xl mb-6 text-xs font-bold ${
                  message.type === "success"
                    ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                    : "bg-red-50 text-red-700 border border-red-200"
                }`}
              >
                {message.text}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Section 1: Personal Info */}
              <div>
                <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-400 mb-4">
                  1. Personal Information
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.name}
                      onChange={e =>
                        setFormData({ ...formData, name: e.target.value })
                      }
                      placeholder="e.g. Jordan Miller"
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-800 focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Phone Number
                    </label>
                    <input
                      type="text"
                      value={formData.phone}
                      onChange={e =>
                        setFormData({ ...formData, phone: e.target.value })
                      }
                      placeholder="+1 (555) 234-5678"
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-800 focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Blood Group
                    </label>
                    <select
                      value={formData.bloodGroup}
                      onChange={e =>
                        setFormData({ ...formData, bloodGroup: e.target.value })
                      }
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-800 focus:ring-2 focus:ring-blue-500 outline-none"
                    >
                      {BLOOD_GROUPS.map(bg => (
                        <option key={bg} value={bg}>
                          {bg}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Section 2: Clinical Alerts (Patients Only) */}
              {isPatient && (
                <div className="pt-4 border-t border-slate-100">
                  <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-400 mb-4">
                    2. Clinical Alerts & Conditions
                  </h3>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                        Allergies (Comma-separated)
                      </label>
                      <input
                        type="text"
                        value={formData.allergies}
                        onChange={e =>
                          setFormData({
                            ...formData,
                            allergies: e.target.value,
                          })
                        }
                        placeholder="e.g. Penicillin, Peanuts, Latex"
                        className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-800 focus:ring-2 focus:ring-blue-500 outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                        Chronic Conditions (Comma-separated)
                      </label>
                      <input
                        type="text"
                        value={formData.chronicConditions}
                        onChange={e =>
                          setFormData({
                            ...formData,
                            chronicConditions: e.target.value,
                          })
                        }
                        placeholder="e.g. Asthma, Type 2 Diabetes, Hypertension"
                        className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-800 focus:ring-2 focus:ring-blue-500 outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Section 3: Emergency Contact */}
              <div className="pt-4 border-t border-slate-100">
                <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-400 mb-4">
                  {isPatient ? "3." : "2."} Emergency Next-of-Kin Contact
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Contact Name
                    </label>
                    <input
                      type="text"
                      value={formData.contactName}
                      onChange={e =>
                        setFormData({
                          ...formData,
                          contactName: e.target.value,
                        })
                      }
                      placeholder="e.g. Sam Miller"
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-800 focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Relationship
                    </label>
                    <input
                      type="text"
                      value={formData.contactRelation}
                      onChange={e =>
                        setFormData({
                          ...formData,
                          contactRelation: e.target.value,
                        })
                      }
                      placeholder="e.g. Spouse / Parent"
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-800 focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                      Emergency Phone
                    </label>
                    <input
                      type="text"
                      value={formData.contactPhone}
                      onChange={e =>
                        setFormData({
                          ...formData,
                          contactPhone: e.target.value,
                        })
                      }
                      placeholder="+1 (555) 999-8888"
                      className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-lg text-sm text-slate-800 focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full py-3.5 bg-[#1B5E4A] hover:bg-[#154b3b] text-white font-bold rounded-xl text-sm transition shadow-sm cursor-pointer disabled:opacity-50"
              >
                {saving ? "Saving Changes..." : `Save ${idTitle}`}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
