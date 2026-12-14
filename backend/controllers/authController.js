import User from "../models/User.js";

// GET /api/auth/profile
export const getProfile = async (req, res) => {
  try {
    const uid = req.user?.uid;
    const email = req.user?.email || `${uid}@truecare.local`;

    let user = await User.findOne({
      $or: [{ uid }, { firebaseUid: uid }, { email }],
    });

    if (!user) {
      user = await User.findOneAndUpdate(
        { email },
        {
          $setOnInsert: {
            uid,
            firebaseUid: uid,
            email,
            name: email.split("@")[0],
            role: "patient",
          },
        },
        { new: true, upsert: true },
      );
    }

    res.status(200).json({ user });
  } catch (error) {
    console.error("Get Profile Error:", error.message);
    res.status(200).json({
      user: {
        uid: req.user?.uid,
        email: req.user?.email,
        name: req.user?.name || "Patient",
        role: "patient",
        bloodGroup: "Unknown",
        allergies: [],
        chronicConditions: [],
      },
    });
  }
};

// PUT /api/auth/profile
export const updateProfile = async (req, res) => {
  try {
    const uid = req.user?.uid;
    const email = req.user?.email || `${uid}@truecare.local`;
    const {
      name,
      accessCode,
      phone,
      bloodGroup,
      allergies,
      chronicConditions,
      emergencyContact,
    } = req.body;

    const updateFields = {
      uid,
      firebaseUid: uid,
      email,
    };

    if (name !== undefined) updateFields.name = name;
    if (phone !== undefined) updateFields.phone = phone;
    if (bloodGroup !== undefined) updateFields.bloodGroup = bloodGroup;
    if (emergencyContact !== undefined)
      updateFields.emergencyContact = emergencyContact;

    // Verify Hospital Staff Access Code against Render Environment Variables
    const trimmedCode = typeof accessCode === "string" ? accessCode.trim() : "";
    const adminEnv = (process.env.ADMIN_ACCESS_CODE || "").trim();
    const doctorEnv = (process.env.DOCTOR_ACCESS_CODE || "").trim();

    if (trimmedCode) {
      if (adminEnv && trimmedCode === adminEnv) {
        updateFields.role = "admin";
      } else if (doctorEnv && trimmedCode === doctorEnv) {
        updateFields.role = "doctor";
      } else {
        return res.status(400).json({
          message: "Invalid Staff Access Code. Your role remains Patient.",
        });
      }
    }

    if (allergies !== undefined) {
      updateFields.allergies = Array.isArray(allergies)
        ? allergies
        : typeof allergies === "string"
          ? allergies
              .split(",")
              .map(s => s.trim())
              .filter(Boolean)
          : [];
    }

    if (chronicConditions !== undefined) {
      updateFields.chronicConditions = Array.isArray(chronicConditions)
        ? chronicConditions
        : typeof chronicConditions === "string"
          ? chronicConditions
              .split(",")
              .map(s => s.trim())
              .filter(Boolean)
          : [];
    }

    // Avoid MongoDB path conflict: only put role in $setOnInsert if not already in $set
    const updateQuery = { $set: updateFields };
    if (!updateFields.role) {
      updateQuery.$setOnInsert = { role: "patient" };
    }

    const user = await User.findOneAndUpdate(
      { $or: [{ uid }, { firebaseUid: uid }, { email }] },
      updateQuery,
      { new: true, upsert: true },
    );

    res.status(200).json({
      message: "Medical profile updated successfully",
      user,
    });
  } catch (error) {
    console.error("Update Profile Error:", error.message);
    return res.status(500).json({
      message: "Database error updating profile: " + error.message,
    });
  }
};
