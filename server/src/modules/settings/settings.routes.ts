import { systemSettingsUpdateSchema } from "@ricportal/shared";
import {
  Router,
  type Request,
  type RequestHandler,
  type Response,
} from "express";
import { requireRole } from "../../core/middleware/authenticate.js";
import { ok } from "../../core/response.js";
import { parseWith } from "../../core/validate.js";
import type { SettingsService } from "./settings.service.js";

export function createSettingsController(service: SettingsService) {
  return {
    get: async (_req: Request, res: Response) => {
      ok(res, await service.get());
    },
    update: async (req: Request, res: Response) => {
      ok(
        res,
        await service.update(parseWith(systemSettingsUpdateSchema, req.body)),
      );
    },
  };
}

export type SettingsController = ReturnType<typeof createSettingsController>;

// Admin only: reached from the Admin Profile, not a sidebar item (J3b).
export function createSettingsRouter(
  controller: SettingsController,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  const guard = [authenticate, requireRole("ADMIN")];
  router.get("/", guard, controller.get);
  router.patch("/", guard, controller.update);
  return router;
}
