import { Navigate, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function ProtectedRoute({ children, allowedRoles }) {
  const { currentUser, dbUser, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-center">
          <span className="w-8 h-8 rounded-lg bg-[#1B5E4A] text-white font-black text-lg inline-flex items-center justify-center mb-3 animate-spin">
            +
          </span>
          <p className="text-xs font-bold text-slate-500 uppercase tracking-wider">
            Verifying Session...
          </p>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <Navigate to="/login" replace />;
  }

  const userRole = String(dbUser?.role || "patient").toLowerCase();
  const normalizedAllowed = Array.isArray(allowedRoles)
    ? allowedRoles.map(role => String(role).toLowerCase())
    : null;

  if (normalizedAllowed && !normalizedAllowed.includes(userRole)) {
    const allowedLabels = normalizedAllowed
      .map(role =>
        role === "admin"
          ? "Hospital Administrators"
          : role === "doctor"
            ? "Medical Doctors"
            : "Patients",
      )
      .join(" and ");

    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <div className="bg-white p-8 rounded-3xl border border-slate-200 shadow-sm">
          <span className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 font-black text-xl inline-flex items-center justify-center mb-4">
            !
          </span>
          <h2 className="text-2xl font-extrabold text-slate-800 mb-2">
            Role Authorization Required
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mb-6 leading-relaxed">
            Your account is currently set to{" "}
            <b className="uppercase text-slate-900">{userRole}</b>. This route
            is restricted to {allowedLabels}.
          </p>

          <div className="flex justify-center">
            <Link
              to="/dashboard"
              className="px-5 py-2.5 bg-[#1B5E4A] hover:bg-[#154b3b] text-white font-bold rounded-xl text-xs transition shadow-sm"
            >
              Return to Dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return children;
}
