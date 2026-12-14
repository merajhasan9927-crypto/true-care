import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import axios from "axios";
import { useAuth } from "../context/AuthContext";

const API_BASE = "https://true-care-i4or.onrender.com/api";

const SERVICES = [
  {
    label: "General Specialist Consultation",
    desc: "1-on-1 outpatient or telemedicine consultation with digital prescription",
    fee: 800,
  },
  {
    label: "Emergency ER Priority Triage",
    desc: "Fast-track emergency room intake and acute stabilization",
    fee: 1500,
  },
  {
    label: "Complete Diagnostic Blood Panel",
    desc: "CBC, lipid profile, glucose, and metabolic screening",
    fee: 1200,
  },
  {
    label: "Follow-Up Review Visit",
    desc: "Post-treatment review and medication adjustment",
    fee: 500,
  },
];

export default function PatientPayments() {
  const { currentUser } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [redirecting, setRedirecting] = useState(false);
  const [selectedService, setSelectedService] = useState(SERVICES[0]);
  const [banner, setBanner] = useState({ type: "", text: "" });

  const loadPayments = async () => {
    if (!currentUser) return;
    try {
      const token = await currentUser.getIdToken();
      const res = await axios.get(`${API_BASE}/payments/my`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setPayments(res.data?.payments || []);
    } catch (err) {
      console.error("Failed to load payments:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const status = searchParams.get("payment");
    if (status === "success") {
      setBanner({
        type: "success",
        text: "Payment completed and verified via SSLCommerz Sandbox!",
      });
      setSearchParams({}, { replace: true });
    } else if (status === "failed") {
      setBanner({
        type: "error",
        text: "Payment failed at the gateway. No amount was charged.",
      });
      setSearchParams({}, { replace: true });
    } else if (status === "cancelled") {
      setBanner({
        type: "error",
        text: "Payment was cancelled by user.",
      });
      setSearchParams({}, { replace: true });
    }

    loadPayments();
  }, [currentUser]);

  const handlePayNow = async () => {
    setRedirecting(true);
    setBanner({ type: "", text: "" });

    try {
      const token = await currentUser.getIdToken();
      const res = await axios.post(
        `${API_BASE}/payments/ssl/init`,
        {
          serviceTitle: selectedService.label,
          amount: selectedService.fee,
        },
        { headers: { Authorization: `Bearer ${token}` } },
      );

      if (res.data?.gatewayUrl) {
        window.location.href = res.data.gatewayUrl;
      } else {
        setBanner({
          type: "error",
          text: "Could not obtain payment gateway URL.",
        });
        setRedirecting(false);
      }
    } catch (err) {
      setBanner({
        type: "error",
        text:
          err.response?.data?.message ||
          "Unable to connect to payment gateway.",
      });
      setRedirecting(false);
    }
  };

  const handleClearPending = async () => {
    try {
      const token = await currentUser.getIdToken();
      await axios.delete(`${API_BASE}/payments/pending`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      loadPayments();
    } catch (err) {
      console.error("Failed to clear pending:", err);
    }
  };

  const hasPending = payments.some(p => p.status === "pending");

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <div className="mb-8">
        <span className="text-[11px] font-black uppercase tracking-widest text-[#1B5E4A]">
          Patient Billing & Instant Checkout
        </span>
        <h1 className="text-3xl font-extrabold text-slate-900 mt-1">
          Consultation & Medical Payments
        </h1>
        <p className="text-sm text-slate-600">
          Select a medical service and pay securely via SSLCommerz (Card, bKash,
          or Nagad).
        </p>
      </div>

      {banner.text && (
        <div
          className={`p-4 rounded-2xl mb-6 text-xs font-bold ${
            banner.type === "success"
              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
              : "bg-red-50 text-red-700 border border-red-200"
          }`}
        >
          {banner.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left: Service Selection & Instant Checkout Card */}
        <div className="lg:col-span-1 space-y-4">
          <div className="bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-400">
              1. Select Medical Service
            </h2>

            <div className="space-y-2.5">
              {SERVICES.map(service => {
                const active = selectedService.label === service.label;
                return (
                  <button
                    key={service.label}
                    type="button"
                    onClick={() => setSelectedService(service)}
                    className={`w-full text-left p-3.5 rounded-2xl border transition cursor-pointer ${
                      active
                        ? "border-[#1B5E4A] bg-emerald-50/50 ring-2 ring-[#1B5E4A]/20"
                        : "border-slate-200 hover:border-slate-300 bg-slate-50/50"
                    }`}
                  >
                    <div className="flex justify-between items-center">
                      <span className="font-extrabold text-xs text-slate-900">
                        {service.label}
                      </span>
                      <span className="font-black text-sm text-[#1B5E4A]">
                        ৳{service.fee}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                      {service.desc}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-between items-center">
              <span className="text-xs font-bold text-slate-500">
                Total Payable
              </span>
              <span className="text-2xl font-black text-slate-900">
                ৳{selectedService.fee}
              </span>
            </div>

            <button
              type="button"
              onClick={handlePayNow}
              disabled={redirecting}
              className="w-full py-3.5 bg-[#1B5E4A] hover:bg-[#154b3b] text-white font-bold rounded-xl text-xs uppercase tracking-wider transition shadow-md cursor-pointer disabled:opacity-50"
            >
              {redirecting
                ? "Opening Secure Checkout..."
                : "Pay Now (Card / bKash / Nagad)"}
            </button>

            <p className="text-[10px] text-center text-slate-400">
              Secured by SSLCommerz Payment Gateway • Instant Digital Receipt
            </p>
          </div>
        </div>

        {/* Right: Digital Receipts */}
        <div className="lg:col-span-2 bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-extrabold uppercase tracking-wider text-slate-400">
              Verified Payment Receipts
            </h2>
            {hasPending && (
              <button
                type="button"
                onClick={handleClearPending}
                className="text-[11px] font-bold text-slate-500 hover:text-red-600 underline cursor-pointer"
              >
                Clear Incomplete Pending
              </button>
            )}
          </div>

          {loading ? (
            <p className="text-xs text-slate-500">Loading receipts...</p>
          ) : payments.length === 0 ? (
            <div className="text-center py-16 text-xs text-slate-500">
              No payments recorded yet. Choose a service on the left and click{" "}
              <strong>Pay Now</strong> to proceed to checkout.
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
                            : p.status === "failed" || p.status === "cancelled"
                              ? "bg-red-100 text-red-700"
                              : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {p.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Method: <strong>{p.method}</strong> • Ref:{" "}
                      <strong className="font-mono">{p.transactionId}</strong>
                    </p>
                  </div>

                  <div className="text-right">
                    <span className="text-base font-black text-slate-900">
                      ৳{p.amount}
                    </span>
                    <span className="block text-[10px] text-slate-400">
                      {new Date(p.createdAt).toLocaleString()}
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
