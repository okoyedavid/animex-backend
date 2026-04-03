const errorHandler = (error, _req, res, _next) => {
  console.error(error);

  const statusCode = error.statusCode || 500;

  res.status(statusCode).json({
    message: error.message || "Internal server error",
    ...(error.details && { details: error.details }),
    ...(process.env.NODE_ENV !== "production" && { stack: error.stack }),
  });
};

export { errorHandler };
