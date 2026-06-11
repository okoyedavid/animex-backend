import { z } from "zod";

const listSecurityRecordsSchema = z.object({
  body: z.object({}).optional().default({}),
  params: z.object({}),
  query: z.object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    before: z.string().datetime().optional(),
    unreadOnly: z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .optional()
      .default("false"),
  }),
});

const readNotificationSchema = z.object({
  body: z.object({}).optional().default({}),
  params: z.object({
    notificationId: z.string().regex(/^[a-f\d]{24}$/i, "Invalid notification id"),
  }),
  query: z.object({}),
});

const readAllNotificationsSchema = z.object({
  body: z.object({}).optional().default({}),
  params: z.object({}),
  query: z.object({}),
});

export {
  listSecurityRecordsSchema,
  readAllNotificationsSchema,
  readNotificationSchema,
};
