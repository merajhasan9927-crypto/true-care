import mongoose from "mongoose";

const paymentSchema = new mongoose.Schema(
  {
    patientUid: {
      type: String,
      required: true,
      index: true,
    },
    patientEmail: {
      type: String,
      required: true,
    },
    patientName: {
      type: String,
      default: "Patient",
    },
    serviceTitle: {
      type: String,
      required: true,
      trim: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 1,
    },
    currency: {
      type: String,
      default: "BDT",
    },
    method: {
      type: String,
      enum: ["bKash", "Nagad", "Rocket", "Bank Transfer"],
      required: true,
    },
    senderPhone: {
      type: String,
      required: true,
      trim: true,
    },
    transactionId: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ["pending", "paid", "rejected"],
      default: "pending",
    },
    verifiedBy: {
      type: String,
      default: "",
    },
  },
  { timestamps: true },
);

const Payment = mongoose.model("Payment", paymentSchema);
export default Payment;
