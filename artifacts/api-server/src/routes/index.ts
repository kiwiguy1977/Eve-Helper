import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import charactersRouter from "./characters";
import piRouter from "./pi";
import industryRouter from "./industry";
import tradeRouter from "./trade";
import dashboardRouter from "./dashboard";
import assetsRouter from "./assets";
import blueprintsRouter from "./blueprints";
import projectsRouter from "./projects";
import settingsRouter from "./settings";
import plannedJobsRouter from "./planned-jobs";
import piPlanRouter from "./pi-plan";
import miningRouter from "./mining";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(charactersRouter);
router.use(piRouter);
router.use(industryRouter);
router.use(tradeRouter);
router.use(dashboardRouter);
router.use(assetsRouter);
router.use(blueprintsRouter);
router.use(projectsRouter);
router.use(settingsRouter);
router.use(plannedJobsRouter);
router.use(piPlanRouter);
router.use(miningRouter);

export default router;
