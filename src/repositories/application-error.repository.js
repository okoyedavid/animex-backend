import { ApplicationError } from "../models/application-error.model.js";

const createApplicationError = (payload) => ApplicationError.create(payload);

const markApplicationErrorResolved = (errorId) =>
  ApplicationError.findOneAndUpdate(
    { errorId },
    { resolvedAt: new Date() },
    { new: true },
  );

export { createApplicationError, markApplicationErrorResolved };
