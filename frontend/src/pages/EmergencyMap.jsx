import { useState, useEffect, useCallback } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { useAuth } from "../context/AuthContext";

const API_BASE = "https://true-care-i4or.onrender.com/api";
const DEFAULT_LOCATION = { lat: 23.7104, lng: 90.4074 };

function getDistanceKm(lat1, lon1, lat2, lon2) {
  const toRad = v => (v * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function getFacilityBadge(tags = {}) {
  if (tags.emergency === "yes") return "Emergency Department";
  if (tags.healthcare === "hospital") return "Hospital";
  return "24/7 Medical Facility";
}

export default function EmergencyMap() {
  const { currentUser, dbUser } = useAuth();
  const [userLoc, setUserLoc] = useState(DEFAULT_LOCATION);
  const [locStatus, setLocStatus] = useState("Detecting your location...");
  const [liveErBeds, setLiveErBeds] = useState(0);
  const [hospitals, setHospitals] = useState([]);
  const [selectedHospital, setSelectedHospital] = useState(null);
  const [loadingHospitals, setLoadingHospitals] = useState(true);
  const [dispatching, setDispatching] = useState(false);
  const [activeSos, setActiveSos] = useState(null);
  const [dispatchMsg, setDispatchMsg] = useState("");
  const [dispatchError, setDispatchError] = useState("");

  const sosStorageKey = currentUser?.uid
    ? `truecare_active_sos_${currentUser.uid}`
    : "truecare_active_sos_guest";

  const fetchLiveErStatus = useCallback(async () => {
    try {
      const res = await axios.get(`${API_BASE}/er/status`);
      const beds =
        res.data?.liveErBeds ??
        res.data?.availableBeds ??
        res.data?.erBeds ??
        res.data?.beds;
      if (typeof beds === "number") {
        setLiveErBeds(beds);
      }
    } catch {
      // Keep current liveErBeds count if endpoint is not exposed publicly
    }
  }, []);

  // Restore active SOS from backend (or localStorage fallback) on reload
  useEffect(() => {
    let isMounted = true;

    const loadActiveSos = async () => {
      try {
        const cached = localStorage.getItem(sosStorageKey);
        if (cached && isMounted) {
          setActiveSos(JSON.parse(cached));
        }
      } catch {
        // Ignore invalid JSON
      }

      if (!currentUser) return;
      try {
        const token = await currentUser.getIdToken();
        const res = await axios.get(`${API_BASE}/dispatch/my-active`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const serverDispatch = res.data?.dispatch || null;
        if (isMounted) {
          if (serverDispatch) {
            setActiveSos(serverDispatch);
            localStorage.setItem(sosStorageKey, JSON.stringify(serverDispatch));
          } else {
            setActiveSos(null);
            localStorage.removeItem(sosStorageKey);
          }
        }
      } catch {
        // Keep cached SOS if endpoint is unreachable
      }
    };

    loadActiveSos();
    return () => {
      isMounted = false;
    };
  }, [currentUser, sosStorageKey]);

  const fetchNearbyHospitals = useCallback(async (lat, lng) => {
    setLoadingHospitals(true);
    try {
      const query = `
        [out:json][timeout:15];
        (
          node["amenity"="hospital"](around:6000,${lat},${lng});
          way["amenity"="hospital"](around:6000,${lat},${lng});
        );
        out center;
      `;

      const res = await axios.post(
        "https://overpass-api.de/api/interpreter",
        `data=${encodeURIComponent(query)}`,
        { headers: { "Content-Type": "application/x-www-form-urlencoded" } },
      );

      const elements = Array.isArray(res.data?.elements)
        ? res.data.elements
        : [];

      const parsed = elements
        .map((el, index) => {
          const hLat = el.lat ?? el.center?.lat;
          const hLng = el.lon ?? el.center?.lon;
          if (typeof hLat !== "number" || typeof hLng !== "number") return null;

          const tags = el.tags || {};
          const name =
            tags.name || tags["name:en"] || `Nearby Hospital #${index + 1}`;
          const distanceKm = getDistanceKm(lat, lng, hLat, hLng);
          const etaMins = Math.max(5, Math.round((distanceKm / 25) * 60));
          const phone = tags.phone || tags["contact:phone"] || "999";
          const address =
            tags["addr:full"] ||
            tags["addr:street"] ||
            tags["addr:suburb"] ||
            "Nearby area";

          return {
            id: String(el.id || index),
            name,
            facilityType: getFacilityBadge(tags),
            address,
            lat: hLat,
            lng: hLng,
            distanceKm: Number(distanceKm.toFixed(1)),
            etaMins,
            phone,
          };
        })
        .filter(Boolean)
        .sort((a, b) => a.distanceKm - b.distanceKm)
        .slice(0, 8);

      if (parsed.length > 0) {
        setHospitals(parsed);
        setSelectedHospital(parsed[0]);
      } else {
        throw new Error("No OSM hospitals in range");
      }
    } catch {
      const fallback = [
        {
          id: "hosp-1",
          name: "Dhaka Medical College & Hospital (Emergency)",
          facilityType: "Emergency Department",
          address: "Secretariat Rd, Dhaka",
          lat: lat + 0.018,
          lng: lng + 0.012,
          distanceKm: Number(
            getDistanceKm(lat, lng, lat + 0.018, lng + 0.012).toFixed(1),
          ),
          etaMins: 14,
          phone: "999",
        },
        {
          id: "hosp-2",
          name: "Local 24/7 Emergency & Trauma Center",
          facilityType: "Emergency Department",
          address: "Nearby Dhaka corridor",
          lat: lat - 0.015,
          lng: lng + 0.022,
          distanceKm: Number(
            getDistanceKm(lat, lng, lat - 0.015, lng + 0.022).toFixed(1),
          ),
          etaMins: 12,
          phone: "999",
        },
        {
          id: "hosp-3",
          name: "Asgar Ali / Nearby General Hospital",
          facilityType: "Hospital",
          address: "Gandaria / Jatrabari belt",
          lat: lat + 0.026,
          lng: lng - 0.015,
          distanceKm: Number(
            getDistanceKm(lat, lng, lat + 0.026, lng - 0.015).toFixed(1),
          ),
          etaMins: 18,
          phone: "10663",
        },
      ].sort((a, b) => a.distanceKm - b.distanceKm);

      setHospitals(fallback);
      setSelectedHospital(fallback[0]);
    } finally {
      setLoadingHospitals(false);
    }
  }, []);

  useEffect(() => {
    fetchLiveErStatus();
  }, [fetchLiveErStatus]);

  useEffect(() => {
    if (!navigator.geolocation) {
      setLocStatus("Using Dhaka area fallback");
      fetchNearbyHospitals(DEFAULT_LOCATION.lat, DEFAULT_LOCATION.lng);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      pos => {
        const coords = {
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        };
        setUserLoc(coords);
        setLocStatus(
          `Live GPS (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})`,
        );
        fetchNearbyHospitals(coords.lat, coords.lng);
      },
      () => {
        setLocStatus("GPS off — showing Dhaka area hospitals");
        fetchNearbyHospitals(DEFAULT_LOCATION.lat, DEFAULT_LOCATION.lng);
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  }, [fetchNearbyHospitals]);

  const handleRequestAmbulance = async () => {
    if (!selectedHospital) return;
    setDispatching(true);
    setDispatchMsg("");
    setDispatchError("");

    const payload = {
      patientName:
        dbUser?.name ||
        currentUser?.displayName ||
        currentUser?.email?.split("@")[0] ||
        "Patient",
      email: currentUser?.email || "",
      hospitalName: selectedHospital.name,
      hospital: selectedHospital.name,
      distanceKm: selectedHospital.distanceKm,
      eta: `~${selectedHospital.etaMins} mins`,
      emergencyNote: `SOS requested for ${selectedHospital.name}`,
      location: userLoc,
      status: "ACTIVE",
    };

    try {
      const headers = currentUser
        ? { Authorization: `Bearer ${await currentUser.getIdToken()}` }
        : {};
      const res = await axios.post(`${API_BASE}/dispatch`, payload, {
        headers,
      });

      const saved = res.data?.dispatch || {
        ...payload,
        _id: `sos-${Date.now()}`,
      };
      setActiveSos(saved);
      localStorage.setItem(sosStorageKey, JSON.stringify(saved));
      setDispatchMsg(
        `Free Emergency Dispatch requested for ${selectedHospital.name} (ETA ~${selectedHospital.etaMins} mins).`,
      );
    } catch (err) {
      const errText =
        err?.response?.data?.message ||
        "Could not reach dispatch server. Please check backend POST /api/dispatch or call 999 immediately.";
      setDispatchError(errText);
      console.error("SOS Dispatch failed:", err?.response?.data || err.message);
    } finally {
      setDispatching(false);
    }
  };

  const handleClearSos = () => {
    setActiveSos(null);
    setDispatchMsg("");
    setDispatchError("");
    localStorage.removeItem(sosStorageKey);
  };

  const bboxPad = 0.04;
  const osmEmbedUrl = `https://www.openstreetmap.org/export/embed.html?bbox=${
    userLoc.lng - bboxPad
  }%2C${userLoc.lat - bboxPad}%2C${userLoc.lng + bboxPad}%2C${
    userLoc.lat + bboxPad
  }&layer=mapnik&marker=${userLoc.lat}%2C${userLoc.lng}`;

  return (
    <div className="max-w-6xl mx-auto px-4 py-8">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div>
          <Link
            to="/dashboard"
            className="text-xs font-semibold text-blue-600 hover:underline inline-block mb-1"
          >
            &larr; Back to Dashboard
          </Link>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-3xl font-extrabold text-slate-900">
              Emergency Routing & Ambulance Dispatch
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-100 text-emerald-800">
              Free Service
            </span>
          </div>
          <p className="text-sm text-slate-600">
            Nearby hospitals within 6 km • {locStatus} • Live ER Beds:{" "}
            <strong className="text-slate-900">{liveErBeds}</strong>
          </p>
        </div>

        <button
          type="button"
          onClick={handleRequestAmbulance}
          disabled={dispatching || !selectedHospital}
          className="px-5 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs uppercase tracking-wider shadow-sm transition cursor-pointer disabled:opacity-50"
        >
          {dispatching ? "Dispatching..." : "Request Ambulance (SOS)"}
        </button>
      </div>

      {dispatchError && (
        <div className="mb-6 p-4 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
          {dispatchError}
        </div>
      )}

      {activeSos && (
        <div className="mb-6 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center justify-between gap-4">
          <span>
            Active SOS: {activeSos.hospitalName || activeSos.hospital} (
            {activeSos.eta || "Dispatched"}) • Status:{" "}
            {activeSos.status || "ACTIVE"}
          </span>
          <button
            type="button"
            onClick={handleClearSos}
            className="px-3 py-1 rounded-lg bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-100 text-[11px] font-bold cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {!activeSos && dispatchMsg && (
        <div className="mb-6 p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">
          {dispatchMsg}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-3xl border border-slate-200 overflow-hidden shadow-sm min-h-[380px]">
          <iframe
            title="Nearby Hospitals Map"
            src={osmEmbedUrl}
            className="w-full h-[380px] border-0"
          />
        </div>

        <div className="lg:col-span-1 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-black uppercase tracking-wider text-slate-500">
              Nearby Hospitals ({hospitals.length})
            </h2>
            <button
              type="button"
              onClick={() => {
                fetchLiveErStatus();
                fetchNearbyHospitals(userLoc.lat, userLoc.lng);
              }}
              className="text-xs font-bold text-[#1B5E4A] hover:underline cursor-pointer"
            >
              Refresh Nearby
            </button>
          </div>

          {loadingHospitals ? (
            <div className="bg-white p-6 rounded-2xl border border-slate-200 text-xs text-slate-500">
              Searching nearby hospitals around you...
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
              {hospitals.map(hosp => {
                const isSelected = selectedHospital?.id === hosp.id;
                return (
                  <div
                    key={hosp.id}
                    onClick={() => setSelectedHospital(hosp)}
                    className={`p-4 rounded-2xl border transition cursor-pointer ${
                      isSelected
                        ? "bg-emerald-50/60 border-[#1B5E4A] ring-2 ring-[#1B5E4A]/20"
                        : "bg-white border-slate-200 hover:border-slate-300"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-extrabold text-sm text-slate-900">
                        {hosp.name}
                      </h3>
                      <span className="text-xs font-black text-[#1B5E4A] shrink-0">
                        {hosp.distanceKm} km
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-slate-600 mt-2">
                      <span>ETA: ~{hosp.etaMins} mins</span>
                      <span className="font-semibold text-slate-700">
                        {hosp.facilityType}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-400 mt-1 truncate">
                      {hosp.address}
                    </p>

                    <div className="flex gap-2 mt-3">
                      <a
                        href={`tel:${hosp.phone}`}
                        onClick={e => e.stopPropagation()}
                        className="flex-1 text-center py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold text-[11px]"
                      >
                        Call ({hosp.phone})
                      </a>
                      <a
                        href={`https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${userLoc.lat}%2C${userLoc.lng}%3B${hosp.lat}%2C${hosp.lng}`}
                        target="_blank"
                        rel="noreferrer"
                        onClick={e => e.stopPropagation()}
                        className="flex-1 text-center py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-[11px]"
                      >
                        Directions
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
