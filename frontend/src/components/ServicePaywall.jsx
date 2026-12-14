import { Link } from "react-router-dom";

export default function ServicePaywall({
  serviceName,
  fee,
  featureLabel,
  subtitle,
  children,
  unlocked,
  loading,
}) {
  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12 text-xs text-slate-500">
        Verifying access pass for {featureLabel}...
      </div>
    );
  }

  if (unlocked) {
    return children;
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-14">
      <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center shadow-sm space-y-4">
        <span className="inline-block text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full bg-red-50 text-red-700 border border-red-200">
          Access Locked • Payment Required
        </span>
        <h2 className="text-2xl font-extrabold text-slate-900">
          {featureLabel} Is Locked
        </h2>
        <p className="text-sm text-slate-600 max-w-md mx-auto">
          {subtitle || (
            <>
              Activate <strong>{serviceName}</strong> (৳{fee}) in Payments to
              unlock {featureLabel}. Emergency ER, Appointments, and Medical ID
              remain free.
            </>
          )}
        </p>
        <div className="pt-2">
          <Link
            to="/payments"
            className="inline-block px-6 py-3 rounded-xl bg-[#1B5E4A] hover:bg-[#154b3b] text-white text-xs font-bold uppercase tracking-wider transition"
          >
            Unlock in Payments (৳{fee})
          </Link>
        </div>
      </div>
    </div>
  );
}
