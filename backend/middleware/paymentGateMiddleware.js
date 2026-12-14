import Payment from "../models/Payment.js";
import User from "../models/User.js";

export const FREE_AI_TRIAL_LIMIT = 10;

// Locks AI Diagnosis after 10 free trials unless user has a paid pass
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

    const dbUser = await User.findOne({
      $or: [{ uid: req.user.uid }, { email: req.user.email }],
    });
    const used = dbUser?.aiTrialsUsed || 0;

    if (used >= FREE_AI_TRIAL_LIMIT) {
      return res.status(402).json({
        code: "PAYMENT_REQUIRED",
        message: `You have used all ${FREE_AI_TRIAL_LIMIT} free AI Diagnosis trials. Purchase a pass in Payments to continue.`,
        trialsUsed: used,
        trialsRemaining: 0,
      });
    }

    if (dbUser) {
      dbUser.aiTrialsUsed = used + 1;
      await dbUser.save();
    }

    req.trialsRemaining = Math.max(0, FREE_AI_TRIAL_LIMIT - (used + 1));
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
