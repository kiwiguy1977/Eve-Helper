import { useState, useCallback } from "react";
import { Link, useParams, useLocation } from "wouter";
import { useGetProject, useUpdateProject, useListCharacters, useGetSettings, useGeneratePlannedJobs, getGetProjectQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Save, ChevronDown, ChevronRight, Loader2, RefreshCw, TrendingUp, Building2, Settings, Zap, PackageCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";

interface BomNode {
  typeId: number;
  typeName: string;
  quantityNeeded: number;
  quantityAvailable: number;
  decision: "buy" | "manufacture" | "pi";
  piTier: number | null;
  assignedCharacterId: number | null;
  children: BomNode[];
  expanded: boolean;
}

const DECISION_COLORS: Record<string, string> = {
  buy: "text-yellow-400 border-yellow-400/40",
  manufacture: "text-blue-400 border-blue-400/40",
  pi: "text-green-400 border-green-400/40",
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
        {/* Expand toggle */}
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

        {/* Name */}
        <span className="flex-1 text-sm font-medium truncate">{node.typeName}</span>

        {/* Quantities */}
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

        {/* Decision */}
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

        {/* Assigned character */}
        {characters.length > 0 && (
          <Select
            value={node.assignedCharacterId?.toString() ?? "none"}
            onValueChange={(v) => onChange({ ...node, assignedCharacterId: v === "none" ? null : parseInt(v) })}
          >
            <SelectTrigger className="h-6 w-32 text-xs">
              <SelectValue placeholder="Assign…" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">—</SelectItem>
              {characters.map((c) => (
                <SelectItem key={c.characterId} value={c.characterId.toString()}>
                  {c.characterName}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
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

  const [bomNodes, setBomNodes] = useState<BomNode[] | null>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [generateDialogOpen, setGenerateDialogOpen] = useState(false);

  const currentBom = bomNodes ?? (project?.data?.bomNodes as BomNode[] | undefined) ?? [];
  const characters = characterList as Array<{ characterId: number; characterName: string }>;

  function countManufactureNodes(nodes: BomNode[]): number {
    let count = 0;
    for (const n of nodes) {
      if (n.decision === "manufacture" && n.assignedCharacterId !== null) count++;
      count += countManufactureNodes(n.children);
    }
    return count;
  }

  const manufactureNodeCount = countManufactureNodes(currentBom);
  const hasManufactureNodes = manufactureNodeCount > 0;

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

      <GenerateJobsDialog
        open={generateDialogOpen}
        onClose={() => setGenerateDialogOpen(false)}
        onConfirm={handleGenerateJobs}
        isPending={generateJobs.isPending}
        manufactureNodeCount={manufactureNodeCount}
        settings={settings}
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
  settings,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  isPending: boolean;
  manufactureNodeCount: number;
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
              <div className="rounded-md bg-muted/40 border border-border p-3 space-y-1.5">
                <div className="flex items-center gap-2 text-xs">
                  <Building2 className="h-3.5 w-3.5 text-primary/70 shrink-0" />
                  <span className="text-muted-foreground">Station:</span>
                  <span className={station ? "text-foreground font-medium" : "italic text-muted-foreground/50"}>
                    {station ? station.locationName : "None configured — set in Settings"}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <TrendingUp className="h-3.5 w-3.5 text-primary/70 shrink-0" />
                  <span className="text-muted-foreground">Material check:</span>
                  <span className="text-foreground">
                    {station ? "Character assets will be checked at the configured station" : "Skipped (no station configured)"}
                  </span>
                </div>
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
