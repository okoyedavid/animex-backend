const validate = (schema) => (req, _res, next) => {
  const result = schema.safeParse({
    body: req.body,
    params: req.params,
    query: req.query,
  });

  if (!result.success) {
    return next(
      Object.assign(new Error("Validation failed"), {
        statusCode: 400,
        details: result.error.flatten(),
      }),
    );
  }

  req.validatedBody = result.data.body;
  req.validatedParams = result.data.params;
  req.validatedQuery = result.data.query;

  next();
};

export { validate };
