import mongoose from "mongoose";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 50,
    },
    avatar: {
      type: String,
      required: false,
    },
    bio: {
      type: String,
      required: false,
    },
    username: {
      type: String,
      required: false,
      unique: true,
      lowercase: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    emailVerifiedAt: {
      type: Date,
      default: null,
      required: false,
    },

    status: {
      type: String,
      enum: ["active", "inactive"],
      default: "active",
    },
    password: {
      type: String,
      required: false,
      minlength: 8,
      select: false,
    },
    signupUserAgent: {
      type: String,
      trim: true,
      default: null,
    },
    signupDeviceName: {
      type: String,
      trim: true,
      default: null,
    },
    signupIpAddress: {
      type: String,
      trim: true,
      default: null,
    },
    signupCity: {
      type: String,
      trim: true,
      default: null,
    },
    signupRegion: {
      type: String,
      trim: true,
      default: null,
    },
    signupCountry: {
      type: String,
      trim: true,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      transform: (_doc, ret) => {
        ret.id = ret._id;
        delete ret._id;
        delete ret.password;
        return ret;
      },
    },
  },
);

const User = mongoose.model("User", userSchema);

export { User };
