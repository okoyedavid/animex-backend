import { recordApplicationError } from "../services/application-error.service.js";

const errorHandler = async (error, req, res, _next) => {
  console.error(error);

  const statusCode = error.statusCode || 500;
  const isServerError = statusCode >= 500;

  if (isServerError) {
    try {
      await recordApplicationError({ error, req, statusCode });
    } catch (trackingError) {
      console.error("Failed to persist application error", trackingError);
    }
  }

  if (res.headersSent) {
    return;
  }

  const responseMessage =
    isServerError && process.env.NODE_ENV === "production"
      ? "Internal server error"
      : error.message || "Internal server error";

  return res.status(statusCode).json({
    message: responseMessage,
    requestId: req.id,
    ...(!isServerError && error.details && { details: error.details }),
    ...(process.env.NODE_ENV !== "production" && isServerError
      ? { stack: error.stack }
      : {}),
  });
};

export { errorHandler };
