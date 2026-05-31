import mongoose from "mongoose";

const verificationTokenSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    purpose: {
      type: String,
      required: true,
      enum: ["verify_email", "reset_password", "change_email"],
      trim: true,
    },
    tokenHash: {
      type: String,
      required: true,
      trim: true,
    },
    expiresAt: {
      type: Date,
      required: true,
      index: true,
    },
    targetEmail: {
      type: String,
      lowercase: true,
      trim: true,
      default: null,
    },
    usedAt: {
      type: Date,
      default: null,
    },
  },
  {
    versionKey: false,
    toJSON: {
      transform: (_doc, ret) => {
        ret.id = ret._id;
        delete ret._id;
        return ret;
      },
    },
  },
);

verificationTokenSchema.index({ userId: 1, purpose: 1 });
verificationTokenSchema.index({ tokenHash: 1 }, { unique: true });

const VerificationToken = mongoose.model(
  "VerificationToken",
  verificationTokenSchema,
);

export { VerificationToken };
