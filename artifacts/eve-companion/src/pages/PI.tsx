import React, { useState, useEffect } from "react";
import { useGetPiColonies, getGetPiColoniesQueryKey, useGetPiSummary, getGetPiSummaryQueryKey, useListProjects, useGetPiPlan } from "@workspace/api-client-react";
import type { PiPlan } from "@workspace/api-client-react";
import { CharacterSelector } from "@/components/CharacterSelector";
import { formatDateTime, getPlanetTypeColor } from "@/lib/formatters";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Globe, AlertTriangle, Factory, Cpu, ArrowRight } from "lucide-react";
import { Link } from "wouter";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const PLANET_TYPE_COLORS: Record<string, string> = {
  temperate: "bg-green-700",
  barren: "bg-stone-600",
  lava: "bg-red-700",
  oceanic: "bg-blue-700",
  ice: "bg-sky-300",
  gas: "bg-yellow-600",
  plasma: "bg-purple-700",
  storm: "bg-slate-600",
};

function formatQty(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return n.toLocaleString();
}

function PiPlanCard({
  projectId,
  projectName,
  onStatus,
}: {
  projectId: string;
  projectName: string;
  onStatus?: (projectId: string, hasPlan: boolean) => void;
}) {
  const { data: plan, isLoading } = useGetPiPlan(projectId);
  const piPlan = plan as PiPlan | null | undefined;

  useEffect(() => {
    if (!isLoading) {
      onStatus?.(projectId, !!piPlan);
    }
  }, [isLoading, piPlan, projectId, onStatus]);

  if (!piPlan) return null;

  return (
    <Card className="bg-card border-border">
      <CardContent className="p-0">
        <div className="flex items-center gap-3 px-4 py-3 border-b border-border/50 bg-muted/20">
          <Globe className="h-4 w-4 text-green-400" />
          <div className="flex-1">
            <h4 className="text-sm font-bold text-foreground">{projectName}</h4>
            <p className="text-[11px] text-muted-foreground">
              {piPlan.cycleDuration}-day cycles · {piPlan.targetProducts.length} PI product{piPlan.targetProducts.length !== 1 ? "s" : ""}
            </p>
          </div>
          <Link href={`/planner/${projectId}`}>
            <span className="text-[11px] text-primary hover:text-primary/80 flex items-center gap-0.5 cursor-pointer">
              View project <ArrowRight className="h-3 w-3" />
            </span>
          </Link>
        </div>

        <div className="px-4 py-3 space-y-3">
          {/* Target products */}
          <div className="flex flex-wrap gap-1.5">
            {piPlan.targetProducts.map((p) => (
              <span
                key={p.typeId}
                className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-green-900/30 border border-green-500/20 text-[11px] text-green-400"
              >
                <span className="font-mono text-[10px]">P{p.tier}</span>
                {p.typeName}
                <span className="text-green-400/60">×{formatQty(p.quantity)}</span>
              </span>
            ))}
          </div>

          {/* Character plans summary */}
          {piPlan.characterPlans.length > 0 && (
            <div className="space-y-2">
              {piPlan.characterPlans.filter((cp) => cp.planets.length > 0).map((charPlan) => (
                <div key={charPlan.characterId} className="rounded-md border border-border/50 overflow-hidden">
                  <div className="px-3 py-1.5 bg-muted/20 border-b border-border/40 flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-green-400" />
                    <span className="text-xs font-medium text-foreground">{charPlan.characterName}</span>
                    <span className="text-[11px] text-muted-foreground ml-auto">
                      {charPlan.planets.length} planet{charPlan.planets.length !== 1 ? "s" : ""}
                    </span>
                  </div>
                  <div className="px-3 py-2">
                    <div className="flex flex-wrap gap-x-3 gap-y-1">
                      {charPlan.planets.map((planet, i) => (
                        <div key={i} className="flex items-center gap-1 text-[11px]">
                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${PLANET_TYPE_COLORS[planet.planetType] ?? "bg-muted"}`} />
                          <span className="text-foreground/80 capitalize">{planet.planetType}</span>
                          <ArrowRight className="h-2.5 w-2.5 text-muted-foreground" />
                          <span className="text-foreground/70">{planet.outputTypeName}</span>
                        </div>
                      ))}
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-0.5 text-[10px] text-muted-foreground">
                      {(() => {
                        const totalHeads = charPlan.planets.reduce((s, p) => s + p.extractorHeads, 0);
                        const totalBasic = charPlan.planets.reduce((s, p) => s + p.basicFactories, 0);
                        const totalAdv = charPlan.planets.reduce((s, p) => s + p.advancedFactories, 0);
                        const totalHT = charPlan.planets.reduce((s, p) => s + p.highTechFactories, 0);
                        return (
                          <>
                            {totalHeads > 0 && <span>{totalHeads} extractor head{totalHeads !== 1 ? "s" : ""}</span>}
                            {totalBasic > 0 && <span>{totalBasic} basic factor{totalBasic !== 1 ? "ies" : "y"}</span>}
                            {totalAdv > 0 && <span>{totalAdv} advanced factor{totalAdv !== 1 ? "ies" : "y"}</span>}
                            {totalHT > 0 && <span>{totalHT} high-tech factor{totalHT !== 1 ? "ies" : "y"}</span>}
                          </>
                        );
                      })()}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* System check warnings */}
          {piPlan.systemCheck.missingPlanetTypes.length > 0 && (
            <div className="flex items-center gap-1.5 text-[11px] text-yellow-400">
              <AlertTriangle className="h-3 w-3 shrink-0" />
              <span>Missing from home system:</span>
              <div className="flex gap-1 flex-wrap">
                {piPlan.systemCheck.missingPlanetTypes.map((t) => (
                  <span key={t} className="capitalize px-1 py-0.5 rounded border border-yellow-400/30 text-[10px]">{t}</span>
                ))}
              </div>
            </div>
          )}

          {piPlan.transfers.length > 0 && (
            <div className="text-[11px] text-muted-foreground">
              {piPlan.transfers.length} inter-character transfer{piPlan.transfers.length !== 1 ? "s" : ""} required
            </div>
          )}

          <div className="text-[10px] text-muted-foreground/40">
            Generated {new Date(piPlan.generatedAt).toLocaleString()}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

function PlannedPiSection() {
  const { data: projects = [], isLoading } = useListProjects();
  const [planStatuses, setPlanStatuses] = useState<Record<string, boolean>>({});

  const handlePlanStatus = React.useCallback((projectId: string, hasPlan: boolean) => {
    setPlanStatuses((prev) => {
      if (prev[projectId] === hasPlan) return prev;
      return { ...prev, [projectId]: hasPlan };
    });
  }, []);

  if (isLoading) {
    return (
      <div className="space-y-4">
        {[1, 2].map((i) => <Skeleton key={i} className="h-48 w-full" />)}
      </div>
    );
  }

  if (projects.length === 0) {
    return (
      <div className="py-12 text-center text-muted-foreground border border-dashed border-border rounded-lg text-sm">
        No production projects found.{" "}
        <Link href="/planner">
          <span className="text-primary hover:text-primary/80 cursor-pointer">Create a project in the Planner</span>
        </Link>{" "}
        and mark materials as PI to generate a plan.
      </div>
    );
  }

  const allChecked = projects.every((p) => p.id in planStatuses);
  const anyPlan = Object.values(planStatuses).some(Boolean);

  return (
    <div className="space-y-4">
      {projects.map((p) => (
        <PiPlanCard
          key={p.id}
          projectId={p.id}
          projectName={p.name}
          onStatus={handlePlanStatus}
        />
      ))}
      {allChecked && !anyPlan && (
        <div className="py-10 text-center text-muted-foreground border border-dashed border-border rounded-lg text-sm">
          No PI plans generated yet.{" "}
          <Link href="/planner">
            <span className="text-primary hover:text-primary/80 cursor-pointer">Open a project in the Planner</span>
          </Link>{" "}
          and click &ldquo;Plan PI&rdquo; to create one.
        </div>
      )}
      {(!allChecked || anyPlan) && (
        <p className="text-xs text-muted-foreground">
          PI plans saved from the Planner. Open a project and click &ldquo;Plan PI&rdquo; to generate or update a plan.
        </p>
      )}
    </div>
  );
}

export function PI() {
  const [characterId, setCharacterId] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<"colonies" | "planned">("colonies");

  const { data: colonies, isLoading: isLoadingColonies } = useGetPiColonies(characterId as number, {
    query: {
      enabled: !!characterId,
      queryKey: getGetPiColoniesQueryKey(characterId as number)
    }
  });

  const { data: summary, isLoading: isLoadingSummary } = useGetPiSummary(characterId as number, {
    query: {
      enabled: !!characterId,
      queryKey: getGetPiSummaryQueryKey(characterId as number)
    }
  });

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-end border-b border-border pb-2">
        <h2 className="text-2xl font-bold tracking-tight uppercase text-primary flex items-center gap-2">
          <Globe className="h-6 w-6" /> Planetary Interaction
        </h2>
        {activeTab === "colonies" && (
          <CharacterSelector selectedId={characterId} onSelect={setCharacterId} />
        )}
      </div>

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "colonies" | "planned")}>
        <TabsList className="mb-4">
          <TabsTrigger value="colonies">Colonies</TabsTrigger>
          <TabsTrigger value="planned">Planned PI</TabsTrigger>
        </TabsList>

        <TabsContent value="colonies">
          {!characterId ? (
            <div className="p-12 text-center text-muted-foreground border border-dashed border-border rounded-lg">
              Please select a character to view PI colonies.
            </div>
          ) : (
            <>
              {/* Summary Stats */}
              {isLoadingSummary ? (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-24 w-full" />)}
                </div>
              ) : summary && (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <Card className="bg-card border-border">
                    <CardContent className="p-4 flex flex-col justify-center">
                      <div className="text-xs text-muted-foreground uppercase mb-1 flex items-center gap-1"><Globe className="w-3 h-3"/> Colonies</div>
                      <div className="text-2xl font-mono font-bold">{summary.totalColonies}</div>
                    </CardContent>
                  </Card>
                  <Card className="bg-card border-border">
                    <CardContent className="p-4 flex flex-col justify-center">
                      <div className="text-xs text-muted-foreground uppercase mb-1 flex items-center gap-1"><Cpu className="w-3 h-3"/> Active Extractors</div>
                      <div className="text-2xl font-mono font-bold">{summary.activeExtractors}</div>
                    </CardContent>
                  </Card>
                  <Card className="bg-card border-border">
                    <CardContent className="p-4 flex flex-col justify-center">
                      <div className="text-xs text-muted-foreground uppercase mb-1 flex items-center gap-1"><Factory className="w-3 h-3"/> Idle Factories</div>
                      <div className="text-2xl font-mono font-bold text-amber-500">{summary.idleFactories}</div>
                    </CardContent>
                  </Card>
                  <Card className="bg-card border-border">
                    <CardContent className="p-4 flex flex-col justify-center">
                      <div className="text-xs text-muted-foreground uppercase mb-1 flex items-center gap-1 text-destructive"><AlertTriangle className="w-3 h-3"/> Expiring Soon</div>
                      <div className="text-2xl font-mono font-bold text-destructive">{summary.extractorsExpiringSoon}</div>
                    </CardContent>
                  </Card>
                </div>
              )}

              {/* Colonies Grid */}
              <div className="mt-8">
                <h3 className="text-lg font-bold tracking-tight uppercase mb-4">Colony Network</h3>
                {isLoadingColonies ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {[1, 2, 3, 4, 5].map(i => <Skeleton key={i} className="h-32 w-full" />)}
                  </div>
                ) : !colonies || colonies.length === 0 ? (
                  <div className="p-8 text-center text-muted-foreground border border-border bg-card rounded-lg">
                    No planetary colonies established for this character.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {colonies.map((colony) => (
                      <Link key={colony.planetId} href={`/pi/${colony.planetId}?char=${characterId}`}>
                        <Card className="bg-card border-border hover:border-primary/50 transition-colors cursor-pointer group">
                          <CardContent className="p-0">
                            <div className="flex items-center p-4 gap-4">
                              <div className={`w-12 h-12 rounded-full flex items-center justify-center border-2 border-background shadow-md ${getPlanetTypeColor(colony.planetType)}`}>
                                <Globe className="w-6 h-6 text-white/50" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <h4 className="font-bold text-foreground truncate group-hover:text-primary transition-colors">{colony.planetName}</h4>
                                <div className="text-xs text-muted-foreground">{colony.solarSystemName} • Level {colony.upgradeLevel}</div>
                              </div>
                              <div className="text-right flex flex-col items-end">
                                <div className="text-xs font-mono bg-secondary px-2 py-1 rounded">
                                  {colony.numPins} PINS
                                </div>
                              </div>
                            </div>
                            <div className="bg-secondary/30 px-4 py-2 text-[10px] text-muted-foreground font-mono flex justify-between border-t border-border">
                              <span>TYPE: {colony.planetType.toUpperCase()}</span>
                              <span>UPDATED: {formatDateTime(colony.lastUpdate)}</span>
                            </div>
                          </CardContent>
                        </Card>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="planned">
          <PlannedPiSection />
        </TabsContent>
      </Tabs>
    </div>
  );
}
