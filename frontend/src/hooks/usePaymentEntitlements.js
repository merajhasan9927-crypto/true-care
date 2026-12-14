import { useState, useEffect, useCallback } from "react";
import axios from "axios";
import { useAuth } from "../context/AuthContext";

const API_BASE = "https://true-care-i4or.onrender.com/api";

export function usePaymentEntitlements() {
  const { currentUser } = useAuth();
  const [entitlements, setEntitlements] = useState({
    canUseAIDiagnosis: true,
    hasPaidAIPass: false,
    trialsUsed: 0,
    trialLimit: 10,
    trialsRemaining: 10,
    canAccessHealthRecords: false,
    paidServices: [],
  });
  const [loading, setLoading] = useState(true);

  const refreshEntitlements = useCallback(async () => {
    if (!currentUser) {
      setLoading(false);
      return;
    }
    try {
      const token = await currentUser.getIdToken();
      const res = await axios.get(
        `${API_BASE}/payments/entitlements?t=${Date.now()}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      if (res.data?.entitlements) {
        setEntitlements(res.data.entitlements);
      }
    } catch (err) {
      console.error("Entitlements check failed:", err);
    } finally {
      setLoading(false);
    }
  }, [currentUser]);

  const syncTrialsFromResponse = useCallback(data => {
    if (typeof data?.trialsRemaining === "number") {
      setEntitlements(prev => ({
        ...prev,
        trialsUsed:
          typeof data.trialsUsed === "number"
            ? data.trialsUsed
            : prev.trialsUsed + 1,
        trialsRemaining: data.trialsRemaining,
        canUseAIDiagnosis: prev.hasPaidAIPass || data.trialsRemaining > 0,
      }));
    }
  }, []);

  useEffect(() => {
    refreshEntitlements();
  }, [refreshEntitlements]);

  return {
    entitlements,
    loading,
    refreshEntitlements,
    syncTrialsFromResponse,
  };
}
