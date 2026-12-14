import crypto from "crypto";
import User from "../models/User.js";

let cachedCerts = null;
let certsExpiry = 0;

async function getFirebasePublicKeys() {
  if (cachedCerts && Date.now() < certsExpiry) {
    return cachedCerts;
  }
  const res = await fetch(
    "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com",
  );
  if (!res.ok) {
    throw new Error("Failed to fetch Firebase public keys");
  }
  const cacheControl = res.headers.get("cache-control") || "";
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/);
  const maxAge = maxAgeMatch
    ? parseInt(maxAgeMatch[1], 10) * 1000
    : 3600 * 1000;

  cachedCerts = await res.json();
  certsExpiry = Date.now() + maxAge;
  return cachedCerts;
}

async function verifyFirebaseIdToken(token) {
  const parts = token.split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed JWT");
  }

  const header = JSON.parse(
    Buffer.from(parts[0], "base64url").toString("utf-8"),
  );
  const payload = JSON.parse(
    Buffer.from(parts[1], "base64url").toString("utf-8"),
  );

  if (header.alg !== "RS256" || !header.kid) {
    throw new Error("Invalid token algorithm or key ID");
  }

  const now = Math.floor(Date.now() / 1000);
  if (payload.exp && payload.exp < now) {
    throw new Error("Token expired");
  }
  if (!payload.sub || !payload.aud) {
    throw new Error("Missing token claims");
  }
  if (payload.iss !== `https://securetoken.google.com/${payload.aud}`) {
    throw new Error("Invalid token issuer");
  }

  const certs = await getFirebasePublicKeys();
  const cert = certs[header.kid];
  if (!cert) {
    throw new Error("Unknown signing certificate");
  }

  const verifier = crypto.createVerify("RSA-SHA256");
  verifier.update(`${parts[0]}.${parts[1]}`);
  const isValid = verifier.verify(cert, parts[2], "base64url");

  if (!isValid) {
    throw new Error("Invalid token signature");
  }

  return payload;
}

export const verifyToken = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res
        .status(401)
        .json({ message: "Unauthorized: No token provided" });
    }

    const token = authHeader.split(" ")[1];
    const decodedToken = await verifyFirebaseIdToken(token);

    const uid = decodedToken.user_id || decodedToken.sub;
    const email = decodedToken.email || `${uid}@truecare.local`;
    const name = decodedToken.name || (email ? email.split("@")[0] : "Patient");

    let userRole = "patient";
    let dbUser = null;

    try {
      dbUser = await User.findOne({
        $or: [{ uid }, { firebaseUid: uid }, { email }],
      });

      if (dbUser && dbUser.role) {
        userRole = dbUser.role;
      }
    } catch (dbErr) {
      console.error("DB lookup error in authMiddleware:", dbErr.message);
      return res
        .status(500)
        .json({ message: "Server error verifying user permissions" });
    }

    req.user = {
      uid,
      email: dbUser?.email || email,
      name: dbUser?.name || name,
      role: userRole,
    };

    next();
  } catch (error) {
    console.error("Auth Middleware Error:", error.message);
    return res
      .status(401)
      .json({ message: "Unauthorized: Token verification failed" });
  }
};

// Role-Based Access Control (RBAC) Guard
export const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: "Unauthorized" });
    }

    const userRole = req.user.role || "patient";
    if (!allowedRoles.includes(userRole)) {
      return res.status(403).json({
        message: `Access denied. Requires [${allowedRoles.join(" or ")}] privileges.`,
      });
    }

    next();
  };
};

export const protect = verifyToken;
export default verifyToken;
