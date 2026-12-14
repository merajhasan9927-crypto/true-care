import Payment from "../models/Payment.js";
import User from "../models/User.js";

export const FREE_AI_TRIAL_LIMIT = 10;

// Locks AI Diagnosis after 10 free trials (atomic MongoDB counter), unless paid pass is active
export const requireAIDiagnosisAccess = async (req, res, next) => {
  try {
    if (req.user?.role === "doctor" || req.user?.role === "admin") {
      return next();
    }

    const activePass = await Payment.findOne({
      $or: [{ patientUid: req.user.uid }, { patientEmail: req.user.email }],
      serviceTitle: {
        $in: [
          "AI Diagnosis Unlimited Pass",
          "General Specialist Consultation",
          "Complete Health Vault & Records",
        ],
      },
      status: "paid",
    });

    if (activePass) {
      req.hasPaidAIPass = true;
      return next();
    }

    const userFilter = {
      $or: [
        { uid: req.user.uid },
        { firebaseUid: req.user.uid },
        { email: req.user.email },
      ],
    };

    const existingUser = await User.findOne(userFilter);
    const currentUsed = existingUser?.aiTrialsUsed || 0;

    if (currentUsed >= FREE_AI_TRIAL_LIMIT) {
      return res.status(402).json({
        code: "PAYMENT_REQUIRED",
        message: `You have used all ${FREE_AI_TRIAL_LIMIT} free AI Diagnosis trials. Purchase a pass in Payments to upgrade and continue.`,
        trialsUsed: currentUsed,
        trialsRemaining: 0,
      });
    }

    const updatedUser = await User.findOneAndUpdate(
      userFilter,
      {
        $inc: { aiTrialsUsed: 1 },
        $setOnInsert: {
          uid: req.user.uid,
          email: req.user.email,
          name: req.user.name || req.user.email?.split("@")[0] || "Patient",
          role: req.user.role || "patient",
        },
      },
      { new: true, upsert: true },
    );

    const newUsed = updatedUser?.aiTrialsUsed || currentUsed + 1;
    req.trialsUsed = newUsed;
    req.trialsRemaining = Math.max(0, FREE_AI_TRIAL_LIMIT - newUsed);
    next();
  } catch (error) {
    console.error("AI Gate Error:", error.message);
    res.status(500).json({ message: "Failed to verify AI Diagnosis access." });
  }
};

// Locks Health Records until a matching paid pass is active
export const requirePaidService = allowedServices => {
  return async (req, res, next) => {
    try {
      if (req.user?.role === "doctor" || req.user?.role === "admin") {
        return next();
      }

      const activePass = await Payment.findOne({
        $or: [{ patientUid: req.user.uid }, { patientEmail: req.user.email }],
        serviceTitle: { $in: allowedServices },
        status: "paid",
      });

      if (!activePass) {
        return res.status(402).json({
          code: "PAYMENT_REQUIRED",
          message: `Access locked: Complete payment for "${allowedServices[0]}" in Payments to unlock this service.`,
          requiredServices: allowedServices,
        });
      }

      req.paymentPass = activePass;
      next();
    } catch (error) {
      console.error("Payment Gate Error:", error.message);
      res.status(500).json({ message: "Failed to verify service access." });
    }
  };
};
