import { Resend } from "resend";

import { env } from "../config/env.js";

const createHttpError = (message, statusCode) =>
  Object.assign(new Error(message), { statusCode });

const createEmailService = ({
  resend = env.resendApiKey ? new Resend(env.resendApiKey) : null,
  fromEmail = env.emailFrom,
  appName = env.appName,
  isProduction = env.nodeEnv === "production",
} = {}) => {
  const sendVerificationOtpEmail = async ({ to, name, otp }) => {
    if (!to || !otp) {
      throw createHttpError("Email recipient and OTP are required", 500);
    }

    if (!resend || !fromEmail) {
      if (isProduction) {
        throw createHttpError("Email service is not configured", 500);
      }

      console.info(`[email:dev] Verification OTP for ${to}: ${otp}`);

      return { id: null, provider: "console" };
    }

    const subject = `Verify your email for ${appName}`;
    const recipientName = name?.trim() || "there";
    const text = [
      `Hi ${recipientName},`,
      "",
      `Your verification code is: ${otp}`,
      "",
      "This code expires in 15 minutes.",
    ].join("\n");
    const html = `
      <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #111827;">
        <p>Hi ${recipientName},</p>
        <p>Your verification code is:</p>
        <p style="font-size: 28px; font-weight: 700; letter-spacing: 0.2em;">${otp}</p>
        <p>This code expires in 15 minutes.</p>
      </div>
    `;

    const { data, error } = await resend.emails.send({
      from: fromEmail,
      to: "okoyedav7@gmail.com",
      subject,
      text,
      html,
    });

    if (error) {
      throw createHttpError("Failed to send verification email", 502);
    }

    return data;
  };

  return {
    sendVerificationOtpEmail,
  };
};

const emailService = createEmailService();

export { createEmailService, emailService };
