import { Router } from "express";
import { getIndustryJobs, resolveNames, ACTIVITY_NAMES } from "../lib/esi";
import { requireAuth } from "../middlewares/requireAuth";

const router = Router();

async function enrichJobs(jobs: Awaited<ReturnType<typeof getIndustryJobs>>) {
  const typeIds = new Set<number>();
  for (const j of jobs) {
    typeIds.add(j.blueprint_type_id);
    if (j.product_type_id) typeIds.add(j.product_type_id);
    typeIds.add(j.facility_id);
  }
  const names = await resolveNames([...typeIds]);

  return jobs.map((j) => ({
    jobId: j.job_id,
    activityId: j.activity_id,
    activityName: ACTIVITY_NAMES[j.activity_id] ?? `Activity ${j.activity_id}`,
    blueprintTypeName: names.get(j.blueprint_type_id) ?? `Blueprint ${j.blueprint_type_id}`,
    productTypeName: j.product_type_id
      ? (names.get(j.product_type_id) ?? `Product ${j.product_type_id}`)
      : names.get(j.blueprint_type_id) ?? `Blueprint ${j.blueprint_type_id}`,
    runs: j.runs,
    status: j.status,
    startDate: j.start_date,
    endDate: j.end_date,
    locationName: names.get(j.facility_id) ?? `Facility ${j.facility_id}`,
    completedRuns: j.completed_runs ?? null,
    probability: j.probability ?? null,
  }));
}

router.get("/characters/:characterId/industry/jobs", requireAuth, async (req, res) => {
  const characterId = parseInt(req.params['characterId'] as string, 10);
  const sessionIds = req.session.characterIds ?? [];

  if (!sessionIds.includes(characterId)) {
    return res.status(403).json({ error: "Not authorized for this character" });
  }

  const jobs = await getIndustryJobs(characterId, false);
  const enriched = await enrichJobs(jobs.filter((j) => j.status === "active" || j.status === "ready"));
  return res.json(enriched);
});

router.get("/characters/:characterId/industry/jobs/history", requireAuth, async (req, res) => {
  const characterId = parseInt(req.params['characterId'] as string, 10);
  const sessionIds = req.session.characterIds ?? [];

  if (!sessionIds.includes(characterId)) {
    return res.status(403).json({ error: "Not authorized for this character" });
  }

  const jobs = await getIndustryJobs(characterId, true);
  const enriched = await enrichJobs(jobs.filter((j) => j.status !== "active"));
  return res.json(enriched.slice(0, 50));
});

router.get("/characters/:characterId/industry/summary", requireAuth, async (req, res) => {
  const characterId = parseInt(req.params['characterId'] as string, 10);
  const sessionIds = req.session.characterIds ?? [];

  if (!sessionIds.includes(characterId)) {
    return res.status(403).json({ error: "Not authorized for this character" });
  }

  const jobs = await getIndustryJobs(characterId, false);
  const activeJobs = jobs.filter((j) => j.status === "active");
  const now = new Date();
  const in24h = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  const completingWithin24h = activeJobs.filter((j) => {
    const end = new Date(j.end_date);
    return end <= in24h;
  }).length;

  const manufacturingJobs = activeJobs.filter((j) => j.activity_id === 1).length;
  const researchJobs = activeJobs.filter((j) => j.activity_id === 3 || j.activity_id === 4 || j.activity_id === 5 || j.activity_id === 8).length;
  const reactionJobs = activeJobs.filter((j) => j.activity_id === 11).length;

  return res.json({
    activeJobs: activeJobs.length,
    completingWithin24h,
    manufacturingSlots: manufacturingJobs,
    researchSlots: researchJobs,
    reactionJobs,
  });
});

export default router;
