import { useState, useCallback } from "react";
import { Link, useParams, useLocation } from "wouter";
import { useGetProject, useUpdateProject, useListCharacters, useGetSettings, useGeneratePlannedJobs, getGetProjectQueryKey, useGeneratePiPlan, useGetPiPlan, getGetPiPlanQueryKey, useListMiningAssignments, useUpdateMiningAssignment, useDeleteMiningAssignment, getListMiningAssignmentsQueryKey } from "@workspace/api-client-react";
import type { PiPlan } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Save, ChevronDown, ChevronRight, Loader2, RefreshCw, TrendingUp, Building2, Settings, Zap, PackageCheck, Globe, AlertTriangle, X, ArrowRight, Pickaxe } from "lucide-react";
import { AssignmentRow } from "./Mining";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/hooks/use-toast";

interface BomNode {
  typeId: number;
  typeName: string;
  quantityNeeded: number;
  quantityAvailable: number;
  decision: "buy" | "manufacture" | "pi";
  piTier: number | null;
  assignedCharacterId: number | null;
  piShared?: boolean;
  children: BomNode[];
  expanded: boolean;
}

const DECISION_COLORS: Record<string, string> = {
  buy: "text-yellow-400 border-yellow-400/40",
  manufacture: "text-blue-400 border-blue-400/40",
  pi: "text-green-400 border-green-400/40",
};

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

function BomRow({
  node,
  depth,
  characters,
  onChange,
  onExpand,
}: {
  node: BomNode;
  depth: number;
  characters: Array<{ characterId: number; characterName: string }>;
  onChange: (updated: BomNode) => void;
  onExpand: (typeId: number) => void;
}) {
  const needsMore = node.quantityAvailable < node.quantityNeeded;
  const deficit = node.quantityNeeded - node.quantityAvailable;

  return (
    <div>
      <div
        className={`flex items-center gap-2 px-3 py-2 rounded hover:bg-secondary/50 group transition-colors`}
        style={{ paddingLeft: `${12 + depth * 20}px` }}
      >
        <button
          className="h-4 w-4 shrink-0 text-muted-foreground hover:text-foreground"
          onClick={() => onExpand(node.typeId)}
        >
          {node.children.length > 0 ? (
            node.expanded ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />
          ) : (
            <span className="h-4 w-4 block" />
          )}
        </button>

        <span className="flex-1 text-sm font-medium truncate">{node.typeName}</span>

        <Tooltip>
          <TooltipTrigger asChild>
            <span className={`text-xs tabular-nums shrink-0 ${needsMore ? "text-orange-400" : "text-muted-foreground"}`}>
              {formatQty(node.quantityAvailable)}/{formatQty(node.quantityNeeded)}
            </span>
          </TooltipTrigger>
          <TooltipContent>
            {needsMore ? `${formatQty(deficit)} still needed` : "Fully covered"}
          </TooltipContent>
        </Tooltip>

        <Select
          value={node.decision}
          onValueChange={(v) => onChange({ ...node, decision: v as BomNode["decision"] })}
        >
          <SelectTrigger className={`h-6 w-28 text-xs border ${DECISION_COLORS[node.decision]}`}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="buy">Buy</SelectItem>
            <SelectItem value="manufacture">Manufacture</SelectItem>
            <SelectItem value="pi">PI</SelectItem>
          </SelectContent>
        </Select>

        {characters.length > 0 && (
          <Select
            value={
              node.decision === "pi" && node.piShared
                ? "shared"
                : node.assignedCharacterId?.toString() ?? "none"
            }
            onValueChange={(v) => {
              if (v === "shared") {
                onChange({ ...node, piShared: true, assignedCharacterId: null });
              } else if (v === "none") {
                onChange({ ...node, piShared: false, assignedCharacterId: null });
              } else {
                onChange({ ...node, piShared: false, assignedCharacterId: parseInt(v) });
              }
            }}
          >
            <SelectTrigger className="h-6 w-36 text-xs">
              <SelectValue placeholder="Assign…" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">—</SelectItem>
              {node.decision === "pi" && (
                <SelectItem value="shared">
                  <span className="flex items-center gap-1.5">
                    <Globe className="h-3 w-3 text-green-400" />
                    Shared (all chars)
                  </span>
                </SelectItem>
              )}
              {characters.map((c) => (
                <SelectItem key={c.characterId} value={c.characterId.toString()}>
                  {c.characterName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        {node.decision === "pi" && node.piShared && (
          <Badge variant="outline" className="h-5 px-1.5 text-xs border-green-500/40 text-green-400 shrink-0">
            shared
          </Badge>
        )}
      </div>

      {node.expanded &&
        node.children.map((child, i) => (
          <BomRow
            key={`${child.typeId}-${i}`}
            node={child}
            depth={depth + 1}
            characters={characters}
            onChange={(updated) => {
              const newChildren = [...node.children];
              newChildren[i] = updated;
              onChange({ ...node, children: newChildren });
            }}
            onExpand={onExpand}
          />
        ))}
    </div>
  );
}

function updateNodeByTypeId(nodes: BomNode[], typeId: number, updater: (n: BomNode) => BomNode): BomNode[] {
  return nodes.map((n) => {
    if (n.typeId === typeId) return updater(n);
    return { ...n, children: updateNodeByTypeId(n.children, typeId, updater) };
  });
}

function collectPiNodes(nodes: BomNode[]): Array<{ typeId: number; typeName: string }> {
  const result: Array<{ typeId: number; typeName: string }> = [];
  for (const n of nodes) {
    if (n.decision === "pi") result.push({ typeId: n.typeId, typeName: n.typeName });
    result.push(...collectPiNodes(n.children));
  }
  return result;
}

const MINERAL_TYPE_IDS = new Set([34, 35, 36, 37, 38, 39, 40, 11399]);

function collectBuyMineralDeficits(nodes: BomNode[]): Array<{ typeId: number; typeName: string; deficit: number }> {
  // Recursively collect buy-decision raw mineral nodes, aggregate quantities by typeId,
  // and exclude any where quantityAvailable already meets the need (deficit <= 0).
  const totals = new Map<number, { typeName: string; needed: number; available: number }>();
  function walk(ns: BomNode[]) {
    for (const n of ns) {
      if (n.decision === "buy" && MINERAL_TYPE_IDS.has(n.typeId)) {
        const existing = totals.get(n.typeId);
        if (existing) {
          existing.needed += n.quantityNeeded;
          existing.available += n.quantityAvailable;
        } else {
          totals.set(n.typeId, { typeName: n.typeName, needed: n.quantityNeeded, available: n.quantityAvailable });
        }
      }
      if (n.children.length) walk(n.children);
    }
  }
  walk(nodes);
  const result: Array<{ typeId: number; typeName: string; deficit: number }> = [];
  for (const [typeId, { typeName, needed, available }] of totals) {
    const deficit = needed - available;
    if (deficit > 0) result.push({ typeId, typeName, deficit });
  }
  return result;
}

export function PlannerDetail() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: project, isLoading } = useGetProject(id, {
    query: { queryKey: getGetProjectQueryKey(id) },
  });
  const { data: characterList = [] } = useListCharacters();
  const { data: settings } = useGetSettings();
  const updateProject = useUpdateProject();
  const generateJobs = useGeneratePlannedJobs();
  const generatePiPlan = useGeneratePiPlan();

  const { data: savedPiPlan, refetch: refetchPiPlan } = useGetPiPlan(id, {
    query: { queryKey: getGetPiPlanQueryKey(id), enabled: !!id },
  });

  const [bomNodes, setBomNodes] = useState<BomNode[] | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [generateDialogOpen, setGenerateDialogOpen] = useState(false);
  const [piPlanOpen, setPiPlanOpen] = useState(false);
  const [cycleDuration, setCycleDuration] = useState<1 | 3 | 5 | 7 | 14>(3);
  const [activePiPlan, setActivePiPlan] = useState<PiPlan | null>(null);
  const [activeTab, setActiveTab] = useState<"bom" | "mining">("bom");

  const { data: miningAssignments = [], refetch: refetchMiningAssignments } = useListMiningAssignments(
    { projectId: id },
    { query: { queryKey: getListMiningAssignmentsQueryKey({ projectId: id }), enabled: activeTab === "mining" } }
  );
  const updateMiningAssignment = useUpdateMiningAssignment();
  const deleteMiningAssignment = useDeleteMiningAssignment();

  const handleMiningUpdate = useCallback(
    async (asgId: string, status: string, quantityDone?: number) => {
      await updateMiningAssignment.mutateAsync({ id: asgId, data: { status: status as "planned" | "active" | "complete", quantityDone } });
      await refetchMiningAssignments();
      if (status === "complete") {
        queryClient.invalidateQueries({ queryKey: getGetProjectQueryKey(id) });
      }
    },
    [updateMiningAssignment, refetchMiningAssignments, queryClient, id]
  );

  const handleMiningDelete = useCallback(
    async (asgId: string) => {
      await deleteMiningAssignment.mutateAsync({ id: asgId });
      await refetchMiningAssignments();
    },
    [deleteMiningAssignment, refetchMiningAssignments]
  );

  const currentBom = bomNodes ?? (project?.data?.bomNodes as BomNode[] | undefined) ?? [];
  const characters = characterList as Array<{ characterId: number; characterName: string }>;

  function collectManufactureAssignments(
    nodes: BomNode[],
    out: Map<number, { characterName: string; count: number }>
  ): void {
    for (const n of nodes) {
      if (n.decision === "manufacture" && n.assignedCharacterId !== null) {
        const char = characters.find((c) => c.characterId === n.assignedCharacterId);
        const name = char?.characterName ?? `Character ${n.assignedCharacterId}`;
        const existing = out.get(n.assignedCharacterId);
        if (existing) existing.count++;
        else out.set(n.assignedCharacterId, { characterName: name, count: 1 });
      }
      collectManufactureAssignments(n.children, out);
    }
  }

  const assignmentMap = new Map<number, { characterName: string; count: number }>();
  collectManufactureAssignments(currentBom, assignmentMap);
  const characterAssignments = [...assignmentMap.values()];
  const manufactureNodeCount = characterAssignments.reduce((s, a) => s + a.count, 0);
  const hasManufactureNodes = manufactureNodeCount > 0;

  const piNodes = collectPiNodes(currentBom);
  const hasPiNodes = piNodes.length > 0;

  const buyMineralDeficits = collectBuyMineralDeficits(currentBom);
  const hasBuyMinerals = buyMineralDeficits.length > 0;

  const handleGenerateJobs = () => {
    generateJobs.mutate(
      { id: project!.id },
      {
        onSuccess: (result) => {
          setGenerateDialogOpen(false);
          toast({
            title: `${result.created} planned job${result.created !== 1 ? "s" : ""} created`,
            description: result.jobs.some((j) => j.deficitCount > 0)
              ? `${result.jobs.filter((j) => j.deficitCount > 0).length} jobs have material deficits — check the shopping list.`
              : "All jobs have materials on hand!",
          });
        },
        onError: (err: unknown) => {
          setGenerateDialogOpen(false);
          const msg = err instanceof Error ? err.message : "Unknown error";
          toast({ title: "Failed to generate jobs", description: msg, variant: "destructive" });
        },
      }
    );
  };

  const doGeneratePiPlan = useCallback(() => {
    generatePiPlan.mutate(
      { id: project!.id, data: { cycleDuration } },
      {
        onSuccess: (plan) => {
          setActivePiPlan(plan);
          queryClient.invalidateQueries({ queryKey: getGetPiPlanQueryKey(id) });
          // Also refresh getProject so project.data.piPlan is in sync;
          // without this, a subsequent BOM save would use stale project data
          // and overwrite (wipe) the newly generated plan.
          queryClient.invalidateQueries({ queryKey: getGetProjectQueryKey(id) });
          toast({ title: "PI plan generated and saved" });
        },
        onError: (err: unknown) => {
          const msg = err instanceof Error ? err.message : "Unknown error";
          toast({ title: "Failed to generate PI plan", description: msg, variant: "destructive" });
        },
      }
    );
  }, [generatePiPlan, project, cycleDuration, queryClient, id, toast]);

  const handleGeneratePiPlan = useCallback(() => {
    if (!project) return;
    if (isDirty) {
      // Auto-save BOM first so the server uses the latest PI node assignments.
      // Preserve piPlan so saving doesn't wipe an existing generated plan.
      updateProject.mutate(
        {
          id: project.id,
          data: {
            data: {
              bomNodes: currentBom,
              notes: project.data?.notes ?? "",
              inventorySynced: project.data?.inventorySynced ?? false,
              ...(project.data?.piPlan !== undefined ? { piPlan: project.data.piPlan } : {}),
            },
          },
        },
        {
          onSuccess: () => {
            setIsDirty(false);
            queryClient.invalidateQueries({ queryKey: getGetProjectQueryKey(id) });
            toast({ title: "BOM saved — generating PI plan…" });
            doGeneratePiPlan();
          },
          onError: () => {
            toast({
              title: "Could not save BOM before generating plan",
              description: "Please save the project manually and try again.",
              variant: "destructive",
            });
          },
        }
      );
    } else {
      doGeneratePiPlan();
    }
  }, [project, isDirty, currentBom, updateProject, queryClient, id, toast, doGeneratePiPlan]);

  const handleNodeChange = useCallback((typeId: number, updated: BomNode) => {
    setBomNodes((prev) => {
      const base = prev ?? (project?.data?.bomNodes as BomNode[] | undefined) ?? [];
      return updateNodeByTypeId(base, typeId, () => updated);
    });
    setIsDirty(true);
  }, [project]);

  const [isExpandingMaterials, setIsExpandingMaterials] = useState(false);

  const handleExpand = useCallback(async (typeId: number) => {
    const found = findNode(currentBom, typeId);
    if (!found) return;

    if (found.expanded) {
      setBomNodes(updateNodeByTypeId(currentBom, typeId, (n) => ({ ...n, expanded: false })));
      setIsDirty(true);
      return;
    }

    if (found.children.length > 0) {
      setBomNodes(updateNodeByTypeId(currentBom, typeId, (n) => ({ ...n, expanded: true })));
      setIsDirty(true);
      return;
    }

    if (found.decision !== "manufacture") {
      return;
    }

    try {
      setIsExpandingMaterials(true);
      const res = await fetch(`/api/blueprints/${typeId}/materials?parentQty=${found.quantityNeeded}&me=${project?.me ?? 10}`);
      if (!res.ok) return;
      const data = await res.json();
      const children: BomNode[] = data.materials ?? [];
      setBomNodes(updateNodeByTypeId(currentBom, typeId, (n) => ({ ...n, expanded: true, children })));
      setIsDirty(true);
    } catch {
      toast({ title: "Could not expand materials", variant: "destructive" });
    } finally {
      setIsExpandingMaterials(false);
    }
  }, [currentBom, project?.me, toast]);

  const handleSave = () => {
    if (!project) return;
    updateProject.mutate(
      {
        id: project.id,
        data: {
          data: {
            bomNodes: currentBom,
            notes: project.data?.notes ?? "",
            inventorySynced: project.data?.inventorySynced ?? false,
            // Preserve piPlan so a manual BOM save never wipes a generated plan.
            ...(project.data?.piPlan !== undefined ? { piPlan: project.data.piPlan } : {}),
          },
        },
      },
      {
        onSuccess: () => {
          setIsDirty(false);
          queryClient.invalidateQueries({ queryKey: ["getProject", { id }] });
          toast({ title: "Project saved" });
        },
        onError: () => toast({ title: "Failed to save", variant: "destructive" }),
      }
    );
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!project) {
    return (
      <div className="text-center py-20 text-muted-foreground">
        <p>Project not found.</p>
      </div>
    );
  }

  const displayedPiPlan = activePiPlan ?? (savedPiPlan as PiPlan | null | undefined);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center gap-4">
        <Button variant="ghost" size="icon" onClick={() => setLocation("/planner")}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="flex-1">
          <h1 className="text-xl font-bold tracking-wider text-primary">{project.name}</h1>
          <p className="text-xs text-muted-foreground">{project.productName}</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <Badge variant="outline" className="text-xs">{project.runs.toLocaleString()} runs</Badge>
          <Badge variant="outline" className="text-xs">ME {project.me}</Badge>
          {isDirty && (
            <Badge variant="outline" className="text-xs text-yellow-400 border-yellow-400/40 animate-pulse">
              Unsaved
            </Badge>
          )}
          {hasPiNodes && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5 border-green-500/40 text-green-400 hover:bg-green-500/10"
                  onClick={() => setPiPlanOpen(true)}
                >
                  <Globe className="h-3.5 w-3.5" /> Plan PI
                  {displayedPiPlan && <span className="h-1.5 w-1.5 rounded-full bg-green-400 ml-0.5" />}
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {`Optimize PI for ${piNodes.length} PI material${piNodes.length !== 1 ? "s" : ""}`}
              </TooltipContent>
            </Tooltip>
          )}
          {hasBuyMinerals && (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5 border-yellow-500/40 text-yellow-400 hover:bg-yellow-500/10"
                  onClick={() => {
                    const mineralsParam = buyMineralDeficits
                      .map((m) => `${m.typeId}:${m.deficit}`)
                      .join(",");
                    setLocation(`/mining?minerals=${encodeURIComponent(mineralsParam)}&projectId=${project!.id}`);
                  }}
                >
                  <Pickaxe className="h-3.5 w-3.5" /> Mine Minerals
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                {`Send ${buyMineralDeficits.length} raw mineral${buyMineralDeficits.length !== 1 ? "s" : ""} deficits to Mining Planner`}
              </TooltipContent>
            </Tooltip>
          )}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="sm"
                variant="outline"
                className="gap-1.5 border-blue-500/40 text-blue-400 hover:bg-blue-500/10"
                disabled={!hasManufactureNodes}
                onClick={() => setGenerateDialogOpen(true)}
              >
                <Zap className="h-3.5 w-3.5" /> Generate Tasks
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {hasManufactureNodes
                ? `Generate industry tasks for ${manufactureNodeCount} manufacture step${manufactureNodeCount !== 1 ? "s" : ""}`
                : "Set at least one BOM node to Manufacture and assign a character first"}
            </TooltipContent>
          </Tooltip>
          <Button
            size="sm"
            className="gap-1.5"
            disabled={!isDirty || updateProject.isPending}
            onClick={handleSave}
          >
            {updateProject.isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            Save
          </Button>
        </div>
      </div>

      {/* Settings context bar */}
      <div className="flex items-center gap-4 px-3 py-2 rounded-md bg-muted/30 border border-border text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <TrendingUp className="h-3.5 w-3.5 text-primary/70" />
          <span className="text-foreground/70">Market prices from:</span>
          <span className={settings?.tradeHubName ? "text-foreground font-medium" : "italic text-muted-foreground/50"}>
            {settings?.tradeHubName ?? "Not configured"}
          </span>
        </span>
        {settings?.preferredStations && settings.preferredStations.length > 0 && (
          <>
            <span className="text-border">|</span>
            <span className="flex items-center gap-1.5">
              <Building2 className="h-3.5 w-3.5 text-primary/70" />
              <span className="text-foreground/70">Preferred stations configured:</span>
              <span className="text-foreground font-medium">{settings.preferredStations.length}</span>
            </span>
          </>
        )}
        {!settings?.tradeHubId && (
          <>
            <span className="text-border">|</span>
            <Link href="/settings">
              <span className="flex items-center gap-1 text-primary hover:text-primary/80 transition-colors cursor-pointer">
                <Settings className="h-3 w-3" />
                Configure in Settings →
              </span>
            </Link>
          </>
        )}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-1 border-b border-border">
        <button
          onClick={() => setActiveTab("bom")}
          className={`px-4 py-2 text-sm font-medium transition-colors border-b-2 -mb-px ${
            activeTab === "bom"
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          Bill of Materials
        </button>
        <button
          onClick={() => setActiveTab("mining")}
          className={`flex items-center gap-1.5 px-4 py-2 text-sm font-medium transition-colors border-b-2 -mb-px ${
            activeTab === "mining"
              ? "border-primary text-foreground"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Pickaxe className="h-3.5 w-3.5" />
          Mining
          {miningAssignments.filter((a) => a.status !== "complete").length > 0 && (
            <Badge variant="outline" className="text-xs h-4 px-1">
              {miningAssignments.filter((a) => a.status !== "complete").length}
            </Badge>
          )}
        </button>
      </div>

      {activeTab === "bom" && (
        <>
          {/* Legend */}
          <div className="flex items-center gap-4 text-xs text-muted-foreground px-1">
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-muted-foreground/40 inline-block" />available/needed</span>
            <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-orange-400 inline-block" />shortage</span>
            <span className="ml-auto text-xs opacity-60">
              {isExpandingMaterials && <RefreshCw className="h-3 w-3 animate-spin inline mr-1" />}
              Click "Manufacture" nodes to expand sub-materials
            </span>
          </div>

          {/* BOM Tree */}
          <div className="border border-border rounded-lg bg-card overflow-hidden">
            <div className="flex items-center gap-2 px-3 py-2 border-b border-border bg-muted/30 text-xs text-muted-foreground font-medium">
              <span className="flex-1">Material</span>
              <span className="w-24 text-right">In Stock/Need</span>
              <span className="w-28">Decision</span>
              {characters.length > 0 && <span className="w-32">Character</span>}
            </div>
            <div className="divide-y divide-border/40">
              {currentBom.length === 0 ? (
                <div className="px-4 py-8 text-center text-sm text-muted-foreground">
                  No blueprint data found for this item.
                </div>
              ) : (
                currentBom.map((node, i) => (
                  <BomRow
                    key={`${node.typeId}-${i}`}
                    node={node}
                    depth={0}
                    characters={characters}
                    onChange={(updated) => handleNodeChange(node.typeId, updated)}
                    onExpand={handleExpand}
                  />
                ))
              )}
            </div>
          </div>
        </>
      )}

      {activeTab === "mining" && (
        <div className="space-y-4">
          {miningAssignments.length === 0 ? (
            <div className="border border-dashed border-border rounded-lg p-10 text-center space-y-3">
              <Pickaxe className="h-8 w-8 text-muted-foreground/40 mx-auto" />
              <p className="text-sm text-muted-foreground">No mining assignments for this project yet.</p>
              {hasBuyMinerals && (
                <Button
                  size="sm"
                  variant="outline"
                  className="gap-1.5 border-yellow-500/40 text-yellow-400 hover:bg-yellow-500/10"
                  onClick={() => {
                    const mineralsParam = buyMineralDeficits
                      .map((m) => `${m.typeId}:${m.deficit}`)
                      .join(",");
                    setLocation(`/mining?minerals=${encodeURIComponent(mineralsParam)}&projectId=${project!.id}`);
                  }}
                >
                  <Pickaxe className="h-3.5 w-3.5" /> Open Mining Planner
                </Button>
              )}
            </div>
          ) : (
            (() => {
              const active = miningAssignments.filter((a) => a.status !== "complete");
              const completed = miningAssignments.filter((a) => a.status === "complete");
              return (
                <div className="space-y-3">
                  {active.map((a) => (
                    <AssignmentRow
                      key={a.id}
                      assignment={a}
                      onUpdate={handleMiningUpdate}
                      onDelete={handleMiningDelete}
                    />
                  ))}
                  {completed.length > 0 && (
                    <details>
                      <summary className="text-sm text-muted-foreground cursor-pointer hover:text-foreground">
                        {completed.length} completed assignment{completed.length !== 1 ? "s" : ""}
                      </summary>
                      <div className="mt-2 space-y-2 opacity-60">
                        {completed.map((a) => (
                          <AssignmentRow
                            key={a.id}
                            assignment={a}
                            onUpdate={handleMiningUpdate}
                            onDelete={handleMiningDelete}
                          />
                        ))}
                      </div>
                    </details>
                  )}
                  <div className="pt-2 flex">
                    <Button
                      size="sm"
                      variant="outline"
                      className="gap-1.5 border-yellow-500/40 text-yellow-400 hover:bg-yellow-500/10"
                      onClick={() => {
                        const mineralsParam = buyMineralDeficits
                          .map((m) => `${m.typeId}:${m.deficit}`)
                          .join(",");
                        const base = `/mining?projectId=${project!.id}`;
                        setLocation(mineralsParam ? `${base}&minerals=${encodeURIComponent(mineralsParam)}` : base);
                      }}
                    >
                      <Pickaxe className="h-3.5 w-3.5" /> Add More in Mining Planner
                    </Button>
                  </div>
                </div>
              );
            })()
          )}
        </div>
      )}

      <GenerateJobsDialog
        open={generateDialogOpen}
        onClose={() => setGenerateDialogOpen(false)}
        onConfirm={handleGenerateJobs}
        isPending={generateJobs.isPending}
        manufactureNodeCount={manufactureNodeCount}
        characterAssignments={characterAssignments}
        settings={settings}
      />

      <PiPlanDrawer
        open={piPlanOpen}
        onClose={() => setPiPlanOpen(false)}
        projectId={project.id}
        piNodeCount={piNodes.length}
        cycleDuration={cycleDuration}
        onCycleDurationChange={setCycleDuration}
        onGenerate={handleGeneratePiPlan}
        isGenerating={generatePiPlan.isPending}
        plan={displayedPiPlan ?? null}
        planetColors={PLANET_TYPE_COLORS}
      />
    </div>
  );
}

function findNode(nodes: BomNode[], typeId: number): BomNode | null {
  for (const n of nodes) {
    if (n.typeId === typeId) return n;
    const found = findNode(n.children, typeId);
    if (found) return found;
  }
  return null;
}

function GenerateJobsDialog({
  open,
  onClose,
  onConfirm,
  isPending,
  manufactureNodeCount,
  characterAssignments,
  settings,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  isPending: boolean;
  manufactureNodeCount: number;
  characterAssignments: Array<{ characterName: string; count: number }>;
  settings?: { tradeHubName?: string | null; preferredStations?: { category: string; locationId: number; locationName: string }[] | null } | null;
}) {
  const station = settings?.preferredStations?.[0];
  return (
    <AlertDialog open={open} onOpenChange={(v) => !v && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <Zap className="h-5 w-5 text-blue-400" /> Generate Industry Tasks
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-3 text-sm text-muted-foreground">
              <p>
                This will create{" "}
                <span className="text-foreground font-medium">{manufactureNodeCount}</span>{" "}
                planned job{manufactureNodeCount !== 1 ? "s" : ""} from the manufacture steps in this project.
                Existing pending/ready jobs will be replaced.
              </p>

              {characterAssignments.length > 0 && (
                <div className="rounded-md bg-muted/40 border border-border p-3 space-y-1.5">
                  <p className="text-xs font-medium text-foreground/70 mb-2">Character assignments</p>
                  {characterAssignments.map((a) => (
                    <div key={a.characterName} className="flex items-center gap-2 text-xs">
                      <span className="h-1.5 w-1.5 rounded-full bg-blue-400 shrink-0" />
                      <span className="text-foreground font-medium flex-1">{a.characterName}</span>
                      <span className="text-muted-foreground">{a.count} job{a.count !== 1 ? "s" : ""}</span>
                      <span className="text-border mx-1">·</span>
                      <Building2 className="h-3 w-3 text-primary/60 shrink-0" />
                      <span className={station ? "text-foreground/80 truncate max-w-[140px]" : "italic text-muted-foreground/50"}>
                        {station ? station.locationName : "No station"}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2 text-xs">
                <TrendingUp className="h-3.5 w-3.5 text-primary/70 shrink-0" />
                <span className="text-muted-foreground">Material check:</span>
                <span className="text-foreground">
                  {station
                    ? "Assets checked per character — inventory reserved across jobs"
                    : "Skipped (no station configured)"}
                </span>
              </div>

              {!station && (
                <p className="text-xs">
                  <Link href="/settings" className="text-primary hover:underline">
                    Configure a preferred station in Settings
                  </Link>{" "}
                  to enable material availability checking.
                </p>
              )}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            className="bg-blue-600 hover:bg-blue-700 gap-1.5"
            disabled={isPending}
            onClick={onConfirm}
          >
            {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <PackageCheck className="h-3.5 w-3.5" />}
            Generate Jobs
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function PiPlanDrawer({
  open,
  onClose,
  projectId: _projectId,
  piNodeCount,
  cycleDuration,
  onCycleDurationChange,
  onGenerate,
  isGenerating,
  plan,
  planetColors,
}: {
  open: boolean;
  onClose: () => void;
  projectId: string;
  piNodeCount: number;
  cycleDuration: 1 | 3 | 5 | 7 | 14;
  onCycleDurationChange: (v: 1 | 3 | 5 | 7 | 14) => void;
  onGenerate: () => void;
  isGenerating: boolean;
  plan: PiPlan | null;
  planetColors: Record<string, string>;
}) {
  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="right" className="w-full max-w-2xl overflow-y-auto p-0">
        <SheetHeader className="px-6 pt-6 pb-4 border-b border-border sticky top-0 bg-background z-10">
          <SheetTitle className="flex items-center gap-2 text-green-400">
            <Globe className="h-5 w-5" /> PI Optimizer
          </SheetTitle>
          <SheetDescription className="text-muted-foreground text-xs">
            {piNodeCount} PI material{piNodeCount !== 1 ? "s" : ""} in this project — configure a cycle duration and generate a planet assignment plan.
          </SheetDescription>
        </SheetHeader>

        <div className="px-6 py-4 space-y-5">
          {/* Cycle picker + generate */}
          <div className="flex items-center gap-3">
            <span className="text-xs text-muted-foreground shrink-0">Cycle duration:</span>
            <div className="flex gap-1">
              {([1, 3, 5, 7, 14] as const).map((d) => (
                <button
                  key={d}
                  onClick={() => onCycleDurationChange(d)}
                  className={`px-2.5 py-1 text-xs rounded border transition-colors ${
                    cycleDuration === d
                      ? "bg-green-500/20 border-green-500/50 text-green-400"
                      : "border-border text-muted-foreground hover:border-border/80"
                  }`}
                >
                  {d}d
                </button>
              ))}
            </div>
            <Button
              size="sm"
              className="ml-auto gap-1.5 bg-green-600 hover:bg-green-700 text-white"
              onClick={onGenerate}
              disabled={isGenerating}
            >
              {isGenerating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              {plan ? "Regenerate" : "Generate Plan"}
            </Button>
          </div>

          {!plan && !isGenerating && (
            <div className="py-12 text-center text-muted-foreground border border-dashed border-border rounded-lg text-sm">
              Click <span className="text-green-400 font-medium">Generate Plan</span> to compute an optimized PI layout for your characters.
            </div>
          )}

          {isGenerating && (
            <div className="py-12 text-center text-muted-foreground">
              <Loader2 className="h-6 w-6 animate-spin mx-auto mb-3 text-green-400" />
              <p className="text-sm">Fetching PI schematics and generating plan…</p>
            </div>
          )}

          {plan && !isGenerating && (
            <>
              {/* Target Products */}
              <section>
                <div className="flex items-center gap-2 mb-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">Target Products</h3>
                  {(() => {
                    const sharedCount = plan.targetProducts.filter((p) => p.shared).length;
                    const soloCount = plan.targetProducts.length - sharedCount;
                    if (sharedCount === 0) return null;
                    return (
                      <span className="text-[10px] text-muted-foreground/70">
                        {sharedCount} shared
                        {soloCount > 0 && ` · ${soloCount} character-specific`}
                      </span>
                    );
                  })()}
                </div>
                <div className="space-y-2">
                  {plan.targetProducts.map((p) => (
                    <div key={p.typeId} className="rounded bg-card border border-border px-3 py-2 space-y-1.5">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-green-900/30 text-green-400 border border-green-500/20">
                          P{p.tier}
                        </span>
                        <span className="flex-1 font-medium text-foreground flex items-center gap-1.5">
                          {p.typeName}
                          {p.shared && (
                            <Badge variant="outline" className="h-4 px-1 text-[9px] border-green-500/40 text-green-400 shrink-0">
                              <Globe className="h-2.5 w-2.5 mr-0.5" />shared
                            </Badge>
                          )}
                        </span>
                        <span className="text-muted-foreground">
                          {formatQty(p.outputPerCycle)}<span className="opacity-50">/cycle</span>
                        </span>
                        <span className="text-border">·</span>
                        <span className="text-muted-foreground">Need: {formatQty(p.quantity)}</span>
                        {p.cyclesNeeded > 1 && (
                          <Badge variant="outline" className="text-[10px] text-yellow-400 border-yellow-400/30">
                            {p.cyclesNeeded} cycles
                          </Badge>
                        )}
                      </div>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <div className="space-y-0.5">
                            <Progress
                              value={p.coveragePercent}
                              className="h-1.5"
                            />
                            <div className="flex justify-between text-[10px] text-muted-foreground/60">
                              <span>{p.coveragePercent}% per-cycle coverage</span>
                              {p.cyclesNeeded > 1 && <span>{p.cyclesNeeded} cycles to fill</span>}
                              {p.cyclesNeeded === 1 && <span className="text-green-400">Single cycle fills need</span>}
                            </div>
                          </div>
                        </TooltipTrigger>
                        <TooltipContent>
                          {formatQty(p.outputPerCycle)} produced vs {formatQty(p.quantity)} needed ({p.coveragePercent}% per cycle)
                        </TooltipContent>
                      </Tooltip>
                    </div>
                  ))}
                </div>
              </section>

              {/* System Check */}
              {(plan.systemCheck.homeSystemName || plan.systemCheck.missingPlanetTypes.length > 0) && (
                <section>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">System Check</h3>
                  <div className="rounded-md border border-border bg-card p-3 space-y-2 text-xs">
                    {plan.systemCheck.homeSystemName && (
                      <div className="flex items-center gap-2">
                        <span className="text-muted-foreground">Home system:</span>
                        <span className="text-foreground font-medium">{plan.systemCheck.homeSystemName}</span>
                      </div>
                    )}
                    {plan.systemCheck.availablePlanetTypes.length > 0 && (
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-muted-foreground shrink-0">Available:</span>
                        {plan.systemCheck.availablePlanetTypes.map((t) => (
                          <span key={t} className={`px-1.5 py-0.5 rounded text-white text-[10px] capitalize ${planetColors[t] ?? "bg-muted"}`}>{t}</span>
                        ))}
                      </div>
                    )}
                    {plan.systemCheck.missingPlanetTypes.length > 0 && (
                      <div className="flex items-center gap-2 flex-wrap">
                        <AlertTriangle className="h-3.5 w-3.5 text-yellow-400 shrink-0" />
                        <span className="text-yellow-400 shrink-0">Missing:</span>
                        {plan.systemCheck.missingPlanetTypes.map((t) => (
                          <span key={t} className="px-1.5 py-0.5 rounded text-[10px] capitalize border border-yellow-400/30 text-yellow-400">{t}</span>
                        ))}
                      </div>
                    )}
                    {plan.systemCheck.nearbySystemSuggestions.length > 0 && (
                      <div className="mt-1 space-y-1">
                        <p className="text-muted-foreground">Nearby systems with missing types:</p>
                        {plan.systemCheck.nearbySystemSuggestions.map((s, i) => (
                          <div key={i} className="flex items-center gap-2 pl-2">
                            <ArrowRight className="h-3 w-3 text-muted-foreground" />
                            <span className="text-foreground font-medium">{s.systemName}</span>
                            <span className="text-[10px] text-muted-foreground/60">
                              {s.jumps} jump{s.jumps !== 1 ? "s" : ""}
                            </span>
                            <div className="flex gap-1">
                              {s.planetTypes.filter((t) => plan.systemCheck.missingPlanetTypes.includes(t)).map((t) => (
                                <span key={t} className={`px-1 py-0.5 rounded text-white text-[10px] capitalize ${planetColors[t] ?? "bg-muted"}`}>{t}</span>
                              ))}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </section>
              )}

              {/* Character Plans */}
              {plan.characterPlans.map((charPlan) => (
                <section key={charPlan.characterId}>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2 flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-green-400" />
                    {charPlan.characterName}
                    <span className="text-muted-foreground/50 font-normal normal-case">— {charPlan.planets.length} planet{charPlan.planets.length !== 1 ? "s" : ""}</span>
                  </h3>
                  <div className="space-y-2">
                    {charPlan.planets.map((planet, i) => (
                      <div key={i} className="rounded-md border border-border bg-card overflow-hidden">
                        <div className="flex items-center gap-2 px-3 py-2 border-b border-border/50 bg-muted/20">
                          <span className={`w-3 h-3 rounded-full ${planetColors[planet.planetType] ?? "bg-muted"}`} />
                          <span className="text-xs font-medium capitalize text-foreground">{planet.planetType} Planet</span>
                          <Badge variant="outline" className="text-[10px] ml-auto capitalize">{planet.role}</Badge>
                          <span className="text-[10px] text-muted-foreground">CCU {planet.ccuLevel}</span>
                        </div>
                        <div className="px-3 py-2">
                          <div className="text-xs text-foreground font-medium mb-1.5">
                            → {planet.outputTypeName}
                            <span className="text-muted-foreground font-normal ml-1">({formatQty(planet.outputPerCycle)}/cycle)</span>
                          </div>
                          <div className="flex flex-wrap gap-x-4 gap-y-0.5 text-[11px] text-muted-foreground">
                            {planet.extractorHeads > 0 && (
                              <span>🔵 {planet.extractorHeads} extractor head{planet.extractorHeads !== 1 ? "s" : ""}
                                {planet.extractedResource && <span className="text-foreground/70"> ({planet.extractedResource.typeName})</span>}
                              </span>
                            )}
                            {planet.basicFactories > 0 && <span>⚙️ {planet.basicFactories} basic factory{planet.basicFactories !== 1 ? "ies" : ""}</span>}
                            {planet.advancedFactories > 0 && <span>🏭 {planet.advancedFactories} advanced factory{planet.advancedFactories !== 1 ? "ies" : ""}</span>}
                            {planet.highTechFactories > 0 && <span>🔬 {planet.highTechFactories} high-tech factory{planet.highTechFactories !== 1 ? "ies" : ""}</span>}
                          </div>
                        </div>
                      </div>
                    ))}
                    {charPlan.planets.length === 0 && (
                      <div className="text-xs text-muted-foreground px-3 py-2">No planets assigned to this character.</div>
                    )}
                  </div>
                </section>
              ))}

              {/* Transfers */}
              {plan.transfers.length > 0 && (
                <section>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-2">Inter-Character Transfers</h3>
                  <div className="space-y-1">
                    {plan.transfers.map((t, i) => (
                      <div key={i} className="flex items-center gap-2 text-xs px-3 py-2 rounded bg-card border border-border">
                        <span className="text-foreground font-medium">{t.fromCharacterName}</span>
                        <ArrowRight className="h-3 w-3 text-muted-foreground" />
                        <span className="text-foreground font-medium">{t.toCharacterName}</span>
                        <span className="flex-1 text-center text-muted-foreground truncate">— {t.typeName}</span>
                        <span className="text-green-400 tabular-nums">{formatQty(t.quantityPerCycle)}/cycle</span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <div className="text-[10px] text-muted-foreground/40 pt-2 border-t border-border/30">
                Generated {new Date(plan.generatedAt).toLocaleString()} · {plan.cycleDuration}-day cycles · Yields are estimates for average planet richness
              </div>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
