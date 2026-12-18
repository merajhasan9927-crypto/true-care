import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { useAuth } from "../context/AuthContext";
import { usePaymentEntitlements } from "../hooks/usePaymentEntitlements";
import ServicePaywall from "../components/ServicePaywall";

function formatActionLabel(action) {
  if (action === "emergency") return "EMERGENCY";
  if (action === "home-care") return "HOME TREATMENT";
  return "CONSULT DOCTOR";
}

export default function AiDiagnosis() {
  const { currentUser } = useAuth();
  const {
    entitlements,
    loading: entitlementsLoading,
    refreshEntitlements,
    syncTrialsFromResponse,
  } = usePaymentEntitlements();

  const [symptomsInput, setSymptomsInput] = useState("");
  const [symptomsList, setSymptomsList] = useState([]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(true);

  // User-scoped localStorage key so different accounts never share cached diagnoses
  const storageKey = currentUser?.uid
    ? `tc_diagnosis_history_${currentUser.uid}`
    : null;

  const fetchHistory = async () => {
    // Clear old shared key if present so it never bleeds into user accounts
    localStorage.removeItem("tc_diagnosis_history");

    if (!currentUser || !storageKey) {
      setHistory([]);
      setHistoryLoading(false);
      return;
    }

    const savedLocal = JSON.parse(localStorage.getItem(storageKey) || "[]");
    if (savedLocal.length > 0) {
      setHistory(savedLocal);
    } else {
      setHistory([]);
      setHistoryLoading(true);
    }

    try {
      const token = await currentUser.getIdToken();
      const res = await axios.get(
        "https://true-care-i4or.onrender.com/api/ai/history",
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      const rawServer = Array.isArray(res.data)
        ? res.data
        : res.data?.history || [];
      const cleanServer = rawServer.map((r, idx) => ({
        _id: String(r?._id || r?.id || "srv-" + idx),
        symptoms: Array.isArray(r?.symptoms)
          ? r.symptoms.map(String)
          : typeof r?.symptoms === "string"
            ? r.symptoms
                .split(",")
                .map(s => s.trim())
                .filter(Boolean)
            : ["Reported symptoms"],
        recommendedAction: [
          "emergency",
          "consult-doctor",
          "home-care",
        ].includes(r?.recommendedAction)
          ? r.recommendedAction
          : "consult-doctor",
        aiAnalysis: String(
          r?.aiAnalysis || r?.summary || "Clinical triage completed.",
        ),
        guidanceLabel: String(r?.guidanceLabel || ""),
        guidanceItems: Array.isArray(r?.guidanceItems)
          ? r.guidanceItems.map(String)
          : [],
        createdAt: r?.createdAt || new Date().toISOString(),
      }));

      // Trust server as source of truth for this user
      localStorage.setItem(storageKey, JSON.stringify(cleanServer));
      setHistory(cleanServer);
    } catch (err) {
      console.error("Failed to load diagnosis history:", err);
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    setResult(null);
    fetchHistory();
  }, [currentUser?.uid]);

  const handleAddSymptom = e => {
    e.preventDefault();
    if (!symptomsInput.trim()) return;
    if (!symptomsList.includes(symptomsInput.trim().toLowerCase())) {
      setSymptomsList([...symptomsList, symptomsInput.trim().toLowerCase()]);
    }
    setSymptomsInput("");
  };

  const handleRemoveSymptom = toRemove => {
    setSymptomsList(symptomsList.filter(s => s !== toRemove));
  };

  const handleAnalyze = async () => {
    if (symptomsList.length === 0 || !currentUser || !storageKey) return;
    setLoading(true);
    setResult(null);

    try {
      const token = await currentUser.getIdToken();
      const res = await axios.post(
        "https://true-care-i4or.onrender.com/api/ai/diagnose",
        { symptoms: symptomsList },
        { headers: { Authorization: `Bearer ${token}` } },
      );

      syncTrialsFromResponse(res.data);

      const raw = res.data?.diagnosis || res.data || {};
      const actionRaw = String(raw.recommendedAction || "").toLowerCase();
      const normalizedAction = actionRaw.includes("emerg")
        ? "emergency"
        : actionRaw.includes("home") || actionRaw.includes("self")
          ? "home-care"
          : "consult-doctor";
      const guidanceLabel = String(
        raw.guidanceLabel || res.data?.guidanceLabel || "",
      );
      const guidanceItems = Array.isArray(raw.guidanceItems)
        ? raw.guidanceItems.map(String)
        : Array.isArray(res.data?.guidanceItems)
          ? res.data.guidanceItems.map(String)
          : [];

      const newRec = {
        _id: String(raw._id || Date.now()),
        symptoms:
          Array.isArray(raw.symptoms) && raw.symptoms.length > 0
            ? raw.symptoms.map(String)
            : [...symptomsList],
        recommendedAction: normalizedAction,
        aiAnalysis: String(
          raw.aiAnalysis || raw.summary || "Clinical evaluation completed.",
        ),
        guidanceLabel,
        guidanceItems,
        createdAt: raw.createdAt || new Date().toISOString(),
      };

      const existing = JSON.parse(localStorage.getItem(storageKey) || "[]");
      const updated = [newRec, ...existing];
      localStorage.setItem(storageKey, JSON.stringify(updated));

      setResult({
        ...raw,
        diagnosis: raw,
        recommendedAction: normalizedAction,
        aiAnalysis: newRec.aiAnalysis,
        guidanceLabel,
        guidanceItems,
      });
      setHistory(updated);
      await refreshEntitlements();
    } catch (err) {
      console.error("Diagnosis error:", err);
      if (err?.response?.status === 402) {
        syncTrialsFromResponse({ trialsRemaining: 0, trialsUsed: 10 });
        await refreshEntitlements();
      }
      alert(err.response?.data?.message || "Failed to analyze symptoms.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <ServicePaywall
      serviceName="AI Diagnosis Unlimited Pass"
      fee={500}
      featureLabel="AI Diagnosis"
      subtitle={`You have used all ${entitlements.trialLimit} free AI Diagnosis trials. Unlock unlimited AI symptom analysis in Payments (Emergency ER, Appointments, and Medical ID remain free).`}
      unlocked={entitlements.canUseAIDiagnosis}
      loading={entitlementsLoading}
    >
      <div className="max-w-6xl mx-auto px-4 py-8">
        <Link
          to="/dashboard"
          className="text-blue-600 hover:underline mb-4 inline-block font-semibold text-sm"
        >
          &larr; Back to Dashboard
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-extrabold text-slate-800">
              AI Symptom Triage & Clinical Assistant
            </h1>
            <p className="text-slate-600">
              Describe your symptoms to receive automated triage assessments and
              persistent medical records.
            </p>
          </div>

          <div className="px-4 py-2.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs shrink-0">
            {entitlements.hasPaidAIPass ? (
              <span className="font-black text-emerald-800 uppercase">
                Unlimited Paid Pass Active
              </span>
            ) : (
              <span className="font-bold text-emerald-900">
                Free Trials Left:{" "}
                <strong className="font-black">
                  {entitlements.trialsRemaining} / {entitlements.trialLimit}
                </strong>
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Triage Generator Panel */}
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
              <h2 className="text-lg font-bold text-slate-800 mb-2">
                Input Symptoms
              </h2>
              <form onSubmit={handleAddSymptom} className="flex gap-2 mb-4">
                <input
                  type="text"
                  value={symptomsInput}
                  onChange={e => setSymptomsInput(e.target.value)}
                  placeholder="e.g. fever, acute chest tightness, dry cough..."
                  className="flex-1 p-3 bg-slate-50 border border-slate-300 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                />
                <button
                  type="submit"
                  className="px-5 py-3 bg-slate-800 hover:bg-slate-900 text-white font-semibold rounded-xl text-sm transition"
                >
                  Add
                </button>
              </form>

              {symptomsList.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-6">
                  {symptomsList.map((sym, idx) => (
                    <span
                      key={idx}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200"
                    >
                      {sym}
                      <button
                        type="button"
                        onClick={() => handleRemoveSymptom(sym)}
                        className="text-blue-400 hover:text-blue-700 font-bold"
                      >
                        &times;
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <button
                onClick={handleAnalyze}
                disabled={loading || symptomsList.length === 0}
                className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-sm transition shadow-sm disabled:bg-blue-300"
              >
                {loading
                  ? "Analyzing Clinical Indicators..."
                  : "Analyze Symptoms with AI"}
              </button>
            </div>

            {/* Diagnosis Result Card */}
            {result && (
              <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-bold text-slate-800">
                    Triage Assessment
                  </h3>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold uppercase ${
                      result.recommendedAction === "emergency"
                        ? "bg-red-100 text-red-800 animate-pulse"
                        : result.recommendedAction === "consult-doctor"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-emerald-100 text-emerald-800"
                    }`}
                  >
                    {formatActionLabel(result.recommendedAction)}
                  </span>
                </div>

                <p className="text-sm text-slate-700 leading-relaxed mb-4 bg-slate-50 p-4 rounded-xl border border-slate-100">
                  {result.aiAnalysis}
                </p>

                {Array.isArray(result.guidanceItems) &&
                  result.guidanceItems.length > 0 && (
                    <div
                      className={`mb-6 p-4 rounded-xl border text-xs space-y-2 ${
                        result.recommendedAction === "emergency"
                          ? "bg-red-50 border-red-200 text-red-900"
                          : result.recommendedAction === "home-care"
                            ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                            : "bg-amber-50 border-amber-200 text-amber-900"
                      }`}
                    >
                      <p className="font-bold uppercase tracking-wide">
                        {result.guidanceLabel || "Recommended Next Steps"}
                      </p>
                      <ul className="list-disc pl-4 space-y-1">
                        {result.guidanceItems.map((item, idx) => (
                          <li key={idx}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                <div className="flex flex-col sm:flex-row gap-3">
                  {result.recommendedAction === "emergency" && (
                    <Link
                      to="/emergency"
                      className="flex-1 text-center bg-red-600 hover:bg-red-700 text-white font-bold py-2.5 px-4 rounded-xl text-xs transition"
                    >
                      Locate Nearest Emergency ER &rarr;
                    </Link>
                  )}
                  {result.recommendedAction === "consult-doctor" && (
                    <Link
                      to="/appointments"
                      className="flex-1 text-center bg-purple-600 hover:bg-purple-700 text-white font-bold py-2.5 px-4 rounded-xl text-xs transition"
                    >
                      Schedule Specialist Consultation &rarr;
                    </Link>
                  )}
                  {result.recommendedAction === "home-care" && (
                    <Link
                      to="/appointments"
                      className="flex-1 text-center bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-2.5 px-4 rounded-xl text-xs transition"
                    >
                      Book Doctor if Symptoms Persist &rarr;
                    </Link>
                  )}
                  <button
                    onClick={() => window.print()}
                    className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold py-2.5 px-4 rounded-xl text-xs transition"
                  >
                    Print Report
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Diagnostic Medical History Sidebar */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-800">
                Past Diagnoses
              </h2>
              <button
                onClick={fetchHistory}
                className="text-xs font-semibold text-blue-600 hover:text-blue-800"
              >
                Refresh
              </button>
            </div>

            {historyLoading ? (
              <p className="text-xs text-slate-500">
                Loading diagnostic records...
              </p>
            ) : history.length === 0 ? (
              <div className="bg-white p-6 rounded-2xl border border-slate-200 text-center">
                <p className="text-xs text-slate-400">
                  No past diagnoses recorded.
                </p>
              </div>
            ) : (
              <div className="space-y-3 max-h-150 overflow-y-auto pr-1">
                {history.map(record => (
                  <div
                    key={record._id}
                    className="p-4 bg-white rounded-xl border border-slate-200 shadow-sm text-xs space-y-2"
                  >
                    <div className="flex justify-between items-start">
                      <span
                        className={`px-2 py-0.5 rounded-full font-bold uppercase text-[10px] ${
                          record.recommendedAction === "emergency"
                            ? "bg-red-100 text-red-700"
                            : record.recommendedAction === "consult-doctor"
                              ? "bg-amber-100 text-amber-700"
                              : "bg-emerald-100 text-emerald-700"
                        }`}
                      >
                        {formatActionLabel(record.recommendedAction)}
                      </span>
                      <span className="text-[10px] text-slate-400">
                        {new Date(record.createdAt).toLocaleDateString()}
                      </span>
                    </div>

                    <p className="text-slate-600 font-medium">
                      <span className="text-slate-400">Symptoms:</span>{" "}
                      {record.symptoms.join(", ")}
                    </p>

                    <p className="text-slate-500 line-clamp-3">
                      {record.aiAnalysis}
                    </p>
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
