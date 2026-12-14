import { useState, useEffect } from "react";
import axios from "axios";
import { useAuth } from "../context/AuthContext";

const API_BASE = "https://true-care-i4or.onrender.com/api";

const SERVICES = [
  { label: "General Specialist Consultation", fee: 800 },
  { label: "Emergency ER Priority Triage", fee: 1500 },
  { label: "Lab & Diagnostic Blood Panel", fee: 1200 },
  { label: "Follow-Up Video / Clinic Visit", fee: 500 },
];

export default function PatientPayments() {
  const { currentUser } = useAuth();
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState({ type: "", text: "" });

  const [form, setForm] = useState({
    serviceTitle: SERVICES[0].label,
    amount: SERVICES[0].fee,
    method: "bKash",
    senderPhone: "",
    transactionId: "",
  });

  const loadPayments = async () => {
    if (!currentUser) return;
    try {
      const token = await currentUser.getIdToken();
      const res = await axios.get(`${API_BASE}/payments/my`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setPayments(res.data?.payments || []);
    } catch (err) {
      console.error("Failed to fetch payments:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPayments();
  }, [currentUser]);

  const handleServiceChange = selectedLabel => {
    const found = SERVICES.find(s => s.label === selectedLabel);
    setForm({
      ...form,
      serviceTitle: selectedLabel,
      amount: found ? found.fee : form.amount,
    });
  };

  const handleSubmit = async e => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback({ type: "", text: "" });

    try {
      const token = await currentUser.getIdToken();
      const res = await axios.post(`${API_BASE}/payments`, form, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setFeedback({
        type: "success",
        text: res.data?.message || "Payment submitted for verification!",
      });
      setForm({ ...form, senderPhone: "", transactionId: "" });
      loadPayments();
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err.response?.data?.message ||
          "Failed to submit payment. Please check details.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <div className="mb-8">
        <span className="text-[11px] font-black uppercase tracking-widest text-[#1B5E4A]">
          Patient Billing Portal
        </span>
        <h1 className="text-3xl font-extrabold text-slate-900 mt-1">
          Consultation & Medical Payments
        </h1>
        <p className="text-sm text-slate-600">
          Pay consultation or diagnostic fees via bKash, Nagad, or Rocket and
          submit your Transaction ID for instant verification.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left: Payment Instructions + Form */}
        <div className="lg:col-span-1 space-y-5">
          <div className="bg-slate-900 text-white p-5 rounded-3xl shadow-md space-y-2">
            <span className="text-[10px] font-black uppercase tracking-widest text-emerald-400">
              Official Hospital Accounts (Send Money)
            </span>
            <p className="text-xs text-slate-300 leading-relaxed">
              Send the exact fee to any of our official mobile banking accounts
              below, then enter your <strong>TrxID</strong> to confirm:
            </p>
            <div className="pt-2 space-y-1.5 text-xs font-mono">
              <div className="flex justify-between bg-slate-800 px-3 py-2 rounded-xl">
                <span className="text-pink-400 font-bold">
                  bKash (Personal)
                </span>
                <span>01700-000000</span>
              </div>
              <div className="flex justify-between bg-slate-800 px-3 py-2 rounded-xl">
                <span className="text-orange-400 font-bold">
                  Nagad (Personal)
                </span>
                <span>01700-000000</span>
              </div>
              <div className="flex justify-between bg-slate-800 px-3 py-2 rounded-xl">
                <span className="text-purple-400 font-bold">Rocket</span>
                <span>01700-0000009</span>
              </div>
            </div>
          </div>

          <form
            onSubmit={handleSubmit}
            className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4"
          >
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-400">
              Submit Payment Receipt
            </h2>

            {feedback.text && (
              <div
                className={`p-3 rounded-xl text-xs font-bold ${
                  feedback.type === "success"
                    ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                    : "bg-red-50 text-red-700 border border-red-200"
                }`}
              >
                {feedback.text}
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Medical Service
              </label>
              <select
                value={form.serviceTitle}
                onChange={e => handleServiceChange(e.target.value)}
                className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 outline-none focus:ring-2 focus:ring-[#1B5E4A]"
              >
                {SERVICES.map(s => (
                  <option key={s.label} value={s.label}>
                    {s.label} — ৳{s.fee}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Amount (BDT)
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  value={form.amount}
                  onChange={e => setForm({ ...form, amount: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 outline-none focus:ring-2 focus:ring-[#1B5E4A]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                  Method
                </label>
                <select
                  value={form.method}
                  onChange={e => setForm({ ...form, method: e.target.value })}
                  className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 outline-none focus:ring-2 focus:ring-[#1B5E4A]"
                >
                  <option value="bKash">bKash</option>
                  <option value="Nagad">Nagad</option>
                  <option value="Rocket">Rocket</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Sender Mobile Number
              </label>
              <input
                type="text"
                required
                value={form.senderPhone}
                onChange={e =>
                  setForm({ ...form, senderPhone: e.target.value })
                }
                placeholder="e.g. 017XXXXXXXX"
                className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-800 outline-none focus:ring-2 focus:ring-[#1B5E4A]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 uppercase mb-1">
                Transaction ID (TrxID)
              </label>
              <input
                type="text"
                required
                value={form.transactionId}
                onChange={e =>
                  setForm({ ...form, transactionId: e.target.value })
                }
                placeholder="e.g. BHG79K2L9P"
                className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-mono uppercase text-slate-800 outline-none focus:ring-2 focus:ring-[#1B5E4A]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 bg-[#1B5E4A] hover:bg-[#154b3b] text-white font-bold rounded-xl text-xs transition cursor-pointer disabled:opacity-50"
            >
              {submitting ? "Submitting..." : "Verify & Submit Payment"}
            </button>
          </form>
        </div>

        {/* Right: Patient Payment History & Digital Receipts */}
        <div className="lg:col-span-2 bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-400 mb-4">
            Your Payment History & Digital Receipts
          </h2>

          {loading ? (
            <p className="text-xs text-slate-500">Loading receipts...</p>
          ) : payments.length === 0 ? (
            <div className="text-center py-12 text-xs text-slate-500">
              No payments submitted yet. Use the form on the left to pay for a
              consultation.
            </div>
          ) : (
            <div className="space-y-3">
              {payments.map(p => (
                <div
                  key={p._id}
                  className="p-4 rounded-2xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-slate-900 text-sm">
                        {p.serviceTitle}
                      </span>
                      <span
                        className={`text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full ${
                          p.status === "paid"
                            ? "bg-emerald-100 text-emerald-700"
                            : p.status === "rejected"
                              ? "bg-red-100 text-red-700"
                              : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {p.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Method: <strong>{p.method}</strong> ({p.senderPhone}) •
                      TrxID:{" "}
                      <strong className="font-mono">{p.transactionId}</strong>
                    </p>
                  </div>

                  <div className="text-right">
                    <span className="text-base font-black text-slate-900">
                      ৳{p.amount}
                    </span>
                    <span className="block text-[10px] text-slate-400">
                      {new Date(p.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
