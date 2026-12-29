import { createMiddleware } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { isDatabaseError, isRuleMessage } from "./db.server";
import { currentMember } from "./session.server";

/** Keeps database details out of the browser, but lets the order rules' own messages through. */
export const friendlyErrors = createMiddleware({ type: "function" }).server(async ({ next }) => {
  try {
    return await next();
  } catch (error) {
    if (isRuleMessage(error)) throw new Error(error.message);
    if (!isDatabaseError(error)) throw error;
    console.error("Database error:", error instanceof Error ? error.message : "unknown");
    throw new Error("Something went wrong. Please try again.");
  }
});

/** Only people with access get past this. Adds them to the function's context. */
export const requireMember = createMiddleware({ type: "function" })
  .middleware([friendlyErrors])
  .server(async ({ next }) => {
    const member = await currentMember(getRequest());
    if (!member) throw new Error("Unauthorized: Please sign in again.");
    return next({ context: { member } });
  });

/** Only people who see every company: they manage people and shared settings. */
export const requireFullAdmin = createMiddleware({ type: "function" })
  .middleware([requireMember])
  .server(async ({ next, context }) => {
    if (!context.member.isFullAdmin) throw new Error("Only full admins can do that");
    return next();
  });
