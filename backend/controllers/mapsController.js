import Hospital from "../models/Hospital.js";

// Haversine formula to compute distance in kilometers
const calculateDistanceKm = (lat1, lon1, lat2, lon2) => {
  const R = 6371; // Earth radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

// Free OpenStreetMap Overpass API endpoints (primary + mirrors)
const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];

// In-memory cache: key -> { hospitals, timestamp }
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const hospitalCache = new Map();

// Fetch real hospitals around (lat, lng) within radiusMeters
const fetchLiveHospitalsFromOSM = async (lat, lng, radiusMeters = 6000) => {
  const query = `
    [out:json][timeout:15];
    (
      node["amenity"="hospital"](around:${radiusMeters},${lat},${lng});
      way["amenity"="hospital"](around:${radiusMeters},${lat},${lng});
      relation["amenity"="hospital"](around:${radiusMeters},${lat},${lng});
    );
    out center;
  `;

  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 12000);

      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": "TrueCare-Emergency-App/1.0",
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });

      clearTimeout(timeout);

      if (!response.ok) continue;

      const data = await response.json();
      if (!data?.elements?.length) continue;

      // Deduplicate by name and extract coordinates + metadata
      const seen = new Set();
      const results = [];

      for (const el of data.elements) {
        const hLat = el.lat ?? el.center?.lat;
        const hLng = el.lon ?? el.center?.lon;
        const tags = el.tags || {};
        const name = tags.name || tags["name:en"] || "";

        if (!hLat || !hLng || !name) continue;

        const key = name.trim().toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);

        const addressParts = [
          tags["addr:housenumber"],
          tags["addr:street"],
          tags["addr:suburb"] || tags["addr:city"],
        ].filter(Boolean);

        results.push({
          id: `osm-${el.type}-${el.id}`,
          name: name.trim(),
          lat: hLat,
          lng: hLng,
          phone: tags.phone || tags["contact:phone"] || "999",
          address: addressParts.join(", ") || "OpenStreetMap Verified Location",
          erBedsAvailable: null,
          status:
            tags.emergency === "yes" ? "Emergency Department" : "Open 24/7",
        });
      }

      if (results.length > 0) return results;
    } catch (err) {
      console.warn(`Overpass endpoint failed (${endpoint}):`, err.message);
    }
  }

  return [];
};

// GET /api/maps/nearby?lat=...&lng=...&radius=...
export const getNearbyHospitals = async (req, res) => {
  try {
    const userLat = parseFloat(req.query.lat) || 23.7393;
    const userLng = parseFloat(req.query.lng) || 90.3827;
    const radiusMeters = Math.min(
      Math.max(parseInt(req.query.radius, 10) || 6000, 1000),
      20000,
    );

    // Round coordinates slightly (~1 km grid) so nearby requests share the cache
    const cacheKey = `${userLat.toFixed(2)}_${userLng.toFixed(2)}_${radiusMeters}`;
    const cached = hospitalCache.get(cacheKey);
    const isFresh = cached && Date.now() - cached.timestamp < CACHE_TTL_MS;

    let rawHospitals = [];

    // 1. Serve fresh cache instantly if available
    if (isFresh) {
      rawHospitals = cached.hospitals;
    } else {
      // 2. Otherwise fetch live hospitals from OpenStreetMap Overpass API
      rawHospitals = await fetchLiveHospitalsFromOSM(
        userLat,
        userLng,
        radiusMeters,
      );

      if (rawHospitals.length > 0) {
        hospitalCache.set(cacheKey, {
          hospitals: rawHospitals,
          timestamp: Date.now(),
        });
      } else if (cached?.hospitals?.length > 0) {
        // 3. If Overpass is busy, reuse last known cached hospitals instead of empty []
        rawHospitals = cached.hospitals;
      }
    }

    // 4. Fallback to MongoDB only if both Overpass and cache are empty
    if (rawHospitals.length === 0) {
      const dbHospitals = await Hospital.find({});
      rawHospitals = dbHospitals.map(h => ({
        id: h._id.toString(),
        name: h.name,
        lat: h.lat,
        lng: h.lng,
        phone: h.phone || "999",
        address: h.address || "Saved Hospital Entry",
        erBedsAvailable: h.erBedsAvailable ?? null,
        status: h.status || "Open 24/7",
      }));
    }

    // 5. Calculate distance and estimated travel time dynamically
    const formatted = rawHospitals.map(h => {
      const dist = calculateDistanceKm(userLat, userLng, h.lat, h.lng);
      const roundedDist = dist.toFixed(1);
      const etaMinutes = Math.max(3, Math.round(dist * 3.2));

      return {
        id: h.id,
        name: h.name,
        lat: h.lat,
        lng: h.lng,
        phone: h.phone,
        address: h.address,
        erBedsAvailable: h.erBedsAvailable,
        status: h.status,
        distance: `${roundedDist} km`,
        eta: `${etaMinutes} mins`,
      };
    });

    // 6. Sort nearest-first and cap at 20 results for a clean UI
    formatted.sort((a, b) => parseFloat(a.distance) - parseFloat(b.distance));

    res.status(200).json({ hospitals: formatted.slice(0, 20) });
  } catch (error) {
    console.error("Maps Nearby Error:", error);
    res.status(500).json({ message: "Failed to fetch nearby hospitals" });
  }
};
