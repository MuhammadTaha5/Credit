import { Router } from "express";
import {
  login,
  logout,
  getMe,
  changePassword,
} from "./auth.controller";

import { authenticate } from "../../middleware/auth.middleware";

const router = Router();

router.post("/login", login);
router.post("/logout", logout);
router.get("/me", authenticate, getMe);

// Change password requires authentication.
router.post("/change-password", authenticate, changePassword);

export default router;