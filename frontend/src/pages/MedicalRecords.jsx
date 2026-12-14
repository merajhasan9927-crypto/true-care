import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { useAuth } from "../context/AuthContext";
import { usePaymentEntitlements } from "../hooks/usePaymentEntitlements";
import ServicePaywall from "../components/ServicePaywall";

const API_BASE = "https://true-care-i4or.onrender.com/api";

export default function MedicalRecords() {
  const { currentUser } = useAuth();
  const { entitlements, loading: entitlementsLoading } =
    usePaymentEntitlements();

  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [diagnosis, setDiagnosis] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const fetchRecords = async () => {
    if (!currentUser || !entitlements.canAccessHealthRecords) {
      setLoading(false);
      return;
    }
    try {
      const token = await currentUser.getIdToken();
      const res = await axios.get(`${API_BASE}/ehr`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const list = Array.isArray(res.data)
        ? res.data
        : res.data?.records || res.data?.ehr || [];
      setRecords(list);
    } catch (err) {
      if (err.response?.status === 402) {
        setError(err.response.data?.message || "Health Records pass required.");
      } else {
        console.error("Failed to fetch medical records:", err);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!entitlementsLoading) {
      fetchRecords();
    }
  }, [currentUser, entitlementsLoading, entitlements.canAccessHealthRecords]);

  const handleSaveRecord = async e => {
    e.preventDefault();
    if (!title.trim() && !diagnosis.trim()) {
      setError("Please enter a record title or diagnosis.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const token = await currentUser.getIdToken();
      await axios.post(
        `${API_BASE}/ehr`,
        {
          title: title.trim() || diagnosis.trim(),
          diagnosis: diagnosis.trim() || title.trim(),
          notes: notes.trim(),
        },
        { headers: { Authorization: `Bearer ${token}` } },
      );
      setTitle("");
      setDiagnosis("");
      setNotes("");
      await fetchRecords();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to save medical record.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ServicePaywall
      serviceName="Complete Health Vault & Records"
      fee={1200}
      featureLabel="Health Records Vault"
      subtitle="Health Records & Lab Vault requires an active Complete Health Vault & Records pass (৳1200). Emergency ER, Appointments, and Medical ID remain free."
      unlocked={entitlements.canAccessHealthRecords}
      loading={entitlementsLoading}
    >
      <div className="max-w-6xl mx-auto px-4 py-8">
        <Link
          to="/dashboard"
          className="text-blue-600 hover:underline mb-4 inline-block font-semibold text-sm"
        >
          &larr; Back to Dashboard
        </Link>

        <div className="mb-6">
          <span className="text-[11px] font-black uppercase tracking-widest text-[#1B5E4A]">
            Encrypted Health Vault • Pass Active
          </span>
          <h1 className="text-3xl font-extrabold text-slate-900 mt-1">
            Health Records & Clinical History
          </h1>
          <p className="text-sm text-slate-600">
            Store prescriptions, diagnostic lab panels, and doctor notes
            securely.
          </p>
        </div>

        {error && (
          <div className="p-4 rounded-2xl mb-6 bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          <form
            onSubmit={handleSaveRecord}
            className="lg:col-span-1 bg-white p-6 rounded-3xl border border-slate-200 shadow-sm space-y-4"
          >
            <h2 className="text-xs font-black uppercase tracking-wider text-slate-400">
              Add Health Record
            </h2>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Report / Prescription Title
              </label>
              <input
                type="text"
                value={title}
                onChange={e => setTitle(e.target.value)}
                placeholder="e.g., Complete Blood Count (CBC)"
                className="w-full p-3 rounded-xl border border-slate-200 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Diagnosis / Condition
              </label>
              <input
                type="text"
                value={diagnosis}
                onChange={e => setDiagnosis(e.target.value)}
                placeholder="e.g., Seasonal Viral Fever"
                className="w-full p-3 rounded-xl border border-slate-200 text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">
                Clinical Notes & Medications
              </label>
              <textarea
                rows={3}
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="Lab values, doctor advice, dosage..."
                className="w-full p-3 rounded-xl border border-slate-200 text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full py-3 rounded-xl bg-[#1B5E4A] hover:bg-[#154b3b] text-white font-bold text-xs uppercase tracking-wider transition cursor-pointer disabled:opacity-50"
            >
              {saving ? "Saving Record..." : "Save to Health Vault"}
            </button>
          </form>

          <div className="lg:col-span-2 bg-white p-6 rounded-3xl border border-slate-200 shadow-sm">
            <h2 className="text-xs font-black uppercase tracking-wider text-slate-400 mb-4">
              Saved Health Records ({records.length})
            </h2>

            {loading ? (
              <p className="text-xs text-slate-500">Loading records...</p>
            ) : records.length === 0 ? (
              <p className="text-xs text-slate-500 py-12 text-center">
                No health records added yet. Use the form on the left to add
                your first record.
              </p>
            ) : (
              <div className="space-y-3">
                {records.map((rec, idx) => (
                  <div
                    key={rec._id || idx}
                    className="p-4 rounded-2xl border border-slate-200 space-y-1"
                  >
                    <div className="flex items-center justify-between">
                      <h3 className="font-extrabold text-sm text-slate-900">
                        {rec.title || rec.diagnosis || "Medical Record"}
                      </h3>
                      {rec.createdAt && (
                        <span className="text-[10px] text-slate-400">
                          {new Date(rec.createdAt).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                    {rec.notes && (
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {rec.notes}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </ServicePaywall>
  );
}
