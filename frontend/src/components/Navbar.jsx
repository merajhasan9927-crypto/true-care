import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function Navbar() {
  const { currentUser, dbUser, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const role = String(dbUser?.role || "patient").toLowerCase();

  const idLabel =
    role === "admin"
      ? "Admin ID"
      : role === "doctor"
        ? "Doctor ID"
        : "Medical ID";

  const handleLogout = async () => {
    try {
      await logout();
      navigate("/login");
    } catch (err) {
      console.error("Logout failed:", err);
    }
  };

  const navLinkClass = path =>
    `px-3 py-1.5 rounded-lg text-xs font-bold transition ${
      location.pathname === path
        ? "bg-emerald-50 text-[#1B5E4A]"
        : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
    }`;

  return (
    <nav className="bg-white border-b border-slate-200 sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2 shrink-0">
          <span className="w-8 h-8 rounded-lg bg-[#1B5E4A] text-white font-black flex items-center justify-center text-base">
            +
          </span>
          <span className="text-lg font-black text-slate-900 tracking-tight">
            TrueCare
          </span>
        </Link>

        {currentUser ? (
          <>
            <div className="hidden md:flex items-center gap-1">
              <Link to="/dashboard" className={navLinkClass("/dashboard")}>
                Dashboard
              </Link>

              {role === "patient" && (
                <Link to="/diagnosis" className={navLinkClass("/diagnosis")}>
                  AI Diagnosis
                </Link>
              )}

              {(role === "patient" || role === "admin") && (
                <Link to="/emergency" className={navLinkClass("/emergency")}>
                  Emergency ER
                </Link>
              )}

              {role === "patient" && (
                <Link
                  to="/appointments"
                  className={navLinkClass("/appointments")}
                >
                  Appointments
                </Link>
              )}

              {role === "patient" && (
                <Link to="/records" className={navLinkClass("/records")}>
                  Health Records
                </Link>
              )}

              <Link to="/profile" className={navLinkClass("/profile")}>
                {idLabel}
              </Link>

              {role === "doctor" && (
                <Link to="/doctor" className={navLinkClass("/doctor")}>
                  Doctor Portal
                </Link>
              )}

              {role === "admin" && (
                <Link to="/admin" className={navLinkClass("/admin")}>
                  Hospital Ops
                </Link>
              )}

              {role === "patient" && (
                <Link to="/payments" className={navLinkClass("/payments")}>
                  Payments
                </Link>
              )}
            </div>

            <div className="flex items-center gap-2.5">
              <span
                className={`px-2.5 py-1 rounded-md text-[10px] font-black uppercase tracking-wider border ${
                  role === "admin"
                    ? "bg-purple-50 text-purple-700 border-purple-200"
                    : role === "doctor"
                      ? "bg-blue-50 text-blue-700 border-blue-200"
                      : "bg-slate-100 text-slate-700 border-slate-200"
                }`}
              >
                {role}
              </span>
              <button
                onClick={handleLogout}
                className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-600 font-bold rounded-lg text-xs transition cursor-pointer"
              >
                Log Out
              </button>
            </div>
          </>
        ) : (
          <div className="flex items-center gap-2">
            <Link
              to="/login"
              className="px-4 py-2 bg-[#1B5E4A] hover:bg-[#154b3b] text-white font-bold rounded-xl text-xs transition"
            >
              Sign In
            </Link>
          </div>
        )}
      </div>
    </nav>
  );
}
