import React, { useState, useCallback, useEffect } from "react";
import { useLocation, useSearch } from "wouter";
import { Pickaxe, Plus, Trash2, CheckCircle2, ChevronDown, ChevronRight, Loader2, AlertTriangle } from "lucide-react";
import {
  useGetMineralList,
  useGetMiningRecommendations,
  useListMiningAssignments,
  useCreateMiningAssignment,
  useUpdateMiningAssignment,
  useDeleteMiningAssignment,
  useGetSettings,
  getGetMiningRecommendationsQueryKey,
} from "@workspace/api-client-react";
import type { MiningSystemRecommendation, MiningAssignment, OreRecommendation } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";

interface MineralEntry {
  typeId: number;
  name: string;
  quantity: string;
}

const STATUS_COLORS: Record<string, string> = {
  planned: "bg-muted text-muted-foreground",
  active: "bg-blue-500/20 text-blue-400 border-blue-500/30",
  complete: "bg-green-500/20 text-green-400 border-green-500/30",
};

function SecBadge({ sec }: { sec: number }) {
  const color =
    sec >= 0.5 ? "text-green-400" : sec >= 0.1 ? "text-yellow-400" : "text-red-400";
  return <span className={`font-mono text-xs font-bold ${color}`}>{sec.toFixed(1)}</span>;
}

function ProgressBar({ done, total }: { done: number; total: number }) {
  const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
  return (
    <div className="w-full bg-muted rounded-full h-1.5 overflow-hidden">
      <div
        className={`h-full rounded-full transition-all ${pct >= 100 ? "bg-green-500" : "bg-primary"}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

function SystemCard({
  system,
  onAssign,
  assigning,
}: {
  system: MiningSystemRecommendation;
  onAssign: (ore: OreRecommendation) => void;
  assigning: boolean;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="border border-border rounded-lg overflow-hidden">
      <button
        className="w-full flex items-center gap-3 px-4 py-3 hover:bg-secondary/50 transition-colors text-left"
        onClick={() => setExpanded((e) => !e)}
      >
        {expanded ? (
          <ChevronDown className="h-4 w-4 text-muted-foreground flex-shrink-0" />
        ) : (
          <ChevronRight className="h-4 w-4 text-muted-foreground flex-shrink-0" />
        )}
        <span className="font-medium text-foreground flex-1">{system.systemName}</span>
        <div className="flex items-center gap-3 text-sm text-muted-foreground">
          <SecBadge sec={system.secStatus} />
          <span>{system.jumps} {system.jumps === 1 ? "jump" : "jumps"}</span>
          <Badge variant="outline" className="text-xs">
            {system.coveredMinerals.length} mineral{system.coveredMinerals.length !== 1 ? "s" : ""}
          </Badge>
        </div>
      </button>

      {expanded && (
        <div className="border-t border-border divide-y divide-border">
          {system.ores.map((ore) => (
            <div key={`${ore.oreTypeId}-${ore.mineralTypeId}`} className="px-4 py-3 flex items-center gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-foreground">{ore.oreName}</span>
                  <span className="text-xs text-muted-foreground">→ {ore.mineralName}</span>
                </div>
                <div className="text-xs text-muted-foreground mt-0.5">
                  {ore.mineralPerHour.toLocaleString()} {ore.mineralName}/hr · {ore.unitsPerHour.toLocaleString()} units/hr · {ore.hoursNeeded}h needed
                </div>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => onAssign(ore)}
                disabled={assigning}
                className="flex-shrink-0"
              >
                <Plus className="h-3 w-3 mr-1" />
                Assign
              </Button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function AssignmentRow({
  assignment,
  onUpdate,
  onDelete,
}: {
  assignment: MiningAssignment;
  onUpdate: (id: string, status: string, quantityDone?: number) => void;
  onDelete: (id: string) => void;
}) {
  const [editQty, setEditQty] = useState(false);
  const [localQty, setLocalQty] = useState(String(assignment.quantityDone));

  const handleQtyBlur = () => {
    setEditQty(false);
    const qty = parseInt(localQty, 10);
    if (!isNaN(qty) && qty !== assignment.quantityDone) {
      onUpdate(assignment.id, assignment.status, qty);
    }
  };

  return (
    <div className="flex items-center gap-3 py-3 px-4 border border-border rounded-lg">
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-medium text-sm text-foreground">{assignment.oreName}</span>
          <span className="text-muted-foreground text-xs">→ {assignment.mineralName}</span>
          {assignment.characterName && (
            <Badge variant="outline" className="text-xs">{assignment.characterName}</Badge>
          )}
          <span className={`text-xs px-1.5 py-0.5 rounded border font-medium ${STATUS_COLORS[assignment.status] ?? STATUS_COLORS.planned}`}>
            {assignment.status}
          </span>
        </div>
        <div className="text-xs text-muted-foreground mt-1">{assignment.systemName}</div>
        <div className="mt-2 flex items-center gap-2">
          <div className="flex-1">
            <ProgressBar done={assignment.quantityDone} total={assignment.quantityTarget} />
          </div>
          {editQty ? (
            <Input
              className="h-6 w-24 text-xs px-1"
              value={localQty}
              onChange={(e) => setLocalQty(e.target.value)}
              onBlur={handleQtyBlur}
              onKeyDown={(e) => e.key === "Enter" && handleQtyBlur()}
              autoFocus
            />
          ) : (
            <button
              className="text-xs text-muted-foreground hover:text-foreground transition-colors"
              onClick={() => setEditQty(true)}
              title="Click to edit quantity done"
            >
              {assignment.quantityDone.toLocaleString()} / {assignment.quantityTarget.toLocaleString()}
            </button>
          )}
        </div>
      </div>
      <div className="flex items-center gap-1 flex-shrink-0">
        {assignment.status !== "active" && (
          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7"
            title="Set active"
            onClick={() => onUpdate(assignment.id, "active")}
          >
            <Pickaxe className="h-3.5 w-3.5 text-blue-400" />
          </Button>
        )}
        {assignment.status !== "complete" && (
          <Button
            size="icon"
            variant="ghost"
            className="h-7 w-7"
            title="Mark complete"
            onClick={() => onUpdate(assignment.id, "complete", assignment.quantityTarget)}
          >
            <CheckCircle2 className="h-3.5 w-3.5 text-green-400" />
          </Button>
        )}
        <Button
          size="icon"
          variant="ghost"
          className="h-7 w-7 text-destructive hover:text-destructive"
          onClick={() => onDelete(assignment.id)}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

export function Mining() {
  const [, setLocation] = useLocation();
  const search = useSearch();
  const { toast } = useToast();

  const { data: settings } = useGetSettings();
  const { data: minerals = [] } = useGetMineralList();

  const [mineralEntries, setMineralEntries] = useState<MineralEntry[]>([]);
  const [urlParamsApplied, setUrlParamsApplied] = useState(false);

  useEffect(() => {
    if (urlParamsApplied || !minerals.length) return;
    const params = new URLSearchParams(search);
    const mineralsParam = params.get("minerals");
    if (!mineralsParam) { setUrlParamsApplied(true); return; }
    const entries: MineralEntry[] = [];
    for (const part of mineralsParam.split(",")) {
      const [typeIdStr, qtyStr] = part.split(":");
      const typeId = parseInt(typeIdStr, 10);
      const qty = parseInt(qtyStr ?? "0", 10);
      if (!typeId || qty <= 0) continue;
      const mineral = minerals.find((m) => m.typeId === typeId);
      if (mineral) entries.push({ typeId, name: mineral.name, quantity: String(qty) });
    }
    if (entries.length) setMineralEntries(entries);
    setUrlParamsApplied(true);
  }, [search, minerals, urlParamsApplied]);
  const [searched, setSearched] = useState(false);
  const [recommendParams, setRecommendParams] = useState<{
    fromSystemId: number;
    minerals: string;
    maxJumps: number;
  } | null>(null);

  const { data: recommendations = [], isFetching: loadingRec } = useGetMiningRecommendations(
    recommendParams ?? { fromSystemId: 0, minerals: "" },
    {
      query: {
        queryKey: getGetMiningRecommendationsQueryKey(recommendParams ?? undefined),
        enabled: !!recommendParams,
        staleTime: 120_000,
      },
    }
  );

  const { data: assignments = [], refetch: refetchAssignments } = useListMiningAssignments({});

  const createAssignment = useCreateMiningAssignment();
  const updateAssignment = useUpdateMiningAssignment();
  const deleteAssignment = useDeleteMiningAssignment();

  const addMineral = useCallback(() => {
    if (!minerals.length) return;
    const first = minerals[0];
    setMineralEntries((prev) => [
      ...prev,
      { typeId: first.typeId, name: first.name, quantity: "10000" },
    ]);
  }, [minerals]);

  const updateEntry = useCallback((idx: number, field: keyof MineralEntry, value: string | number) => {
    setMineralEntries((prev) => {
      const next = [...prev];
      if (field === "typeId") {
        const m = minerals.find((m) => m.typeId === Number(value));
        next[idx] = { ...next[idx], typeId: Number(value), name: m?.name ?? "" };
      } else if (field === "quantity") {
        next[idx] = { ...next[idx], quantity: String(value) };
      }
      return next;
    });
  }, [minerals]);

  const removeEntry = useCallback((idx: number) => {
    setMineralEntries((prev) => prev.filter((_, i) => i !== idx));
  }, []);

  const handleSearch = useCallback(() => {
    const fromSystemId = settings?.homeSystemId;
    if (!fromSystemId) {
      toast({ title: "Set home system", description: "Go to Settings and set your home system first.", variant: "destructive" });
      return;
    }
    const valid = mineralEntries.filter((e) => parseInt(e.quantity, 10) > 0);
    if (!valid.length) {
      toast({ title: "Add minerals", description: "Add at least one mineral requirement.", variant: "destructive" });
      return;
    }
    const mineralsStr = valid.map((e) => `${e.typeId}:${parseInt(e.quantity, 10)}`).join(",");
    setRecommendParams({ fromSystemId, minerals: mineralsStr, maxJumps: 5 });
    setSearched(true);
  }, [settings, mineralEntries, toast]);

  const handleAssign = useCallback(
    async (system: MiningSystemRecommendation, ore: OreRecommendation) => {
      const qty = mineralEntries.find((e) => e.typeId === ore.mineralTypeId);
      await createAssignment.mutateAsync({
        data: {
          systemId: system.systemId,
          systemName: system.systemName,
          oreTypeId: ore.oreTypeId,
          oreName: ore.oreName,
          mineralTypeId: ore.mineralTypeId,
          mineralName: ore.mineralName,
          quantityTarget: parseInt(qty?.quantity ?? "1000", 10),
        },
      });
      await refetchAssignments();
      toast({ title: "Assignment created", description: `Mining ${ore.oreName} in ${system.systemName}` });
    },
    [mineralEntries, createAssignment, refetchAssignments, toast]
  );

  const handleUpdate = useCallback(
    async (id: string, status: string, quantityDone?: number) => {
      await updateAssignment.mutateAsync({ id, data: { status: status as "planned" | "active" | "complete", quantityDone } });
      await refetchAssignments();
    },
    [updateAssignment, refetchAssignments]
  );

  const handleDelete = useCallback(
    async (id: string) => {
      await deleteAssignment.mutateAsync({ id });
      await refetchAssignments();
    },
    [deleteAssignment, refetchAssignments]
  );

  const activeAssignments = assignments.filter((a) => a.status !== "complete");
  const completedAssignments = assignments.filter((a) => a.status === "complete");

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
          <Pickaxe className="h-6 w-6 text-primary" />
          Mining Planner
        </h1>
        <p className="text-muted-foreground text-sm mt-1">
          Plan asteroid belt mining to source raw minerals for your production projects.
        </p>
      </div>

      {!settings?.homeSystemId && (
        <div className="flex items-center gap-3 p-4 rounded-lg border border-yellow-500/30 bg-yellow-500/10 text-yellow-400 text-sm">
          <AlertTriangle className="h-4 w-4 flex-shrink-0" />
          <span>Set your home system in <button className="underline" onClick={() => setLocation("/settings")}>Settings</button> to enable system recommendations.</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-foreground">Mineral Requirements</h2>
            <Button size="sm" variant="outline" onClick={addMineral} disabled={!minerals.length}>
              <Plus className="h-3.5 w-3.5 mr-1" />
              Add Mineral
            </Button>
          </div>

          {mineralEntries.length === 0 ? (
            <div className="border border-dashed border-border rounded-lg p-8 text-center text-muted-foreground text-sm">
              Add minerals to find systems where you can mine them.
            </div>
          ) : (
            <div className="space-y-2">
              {mineralEntries.map((entry, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <select
                    className="flex-1 h-9 rounded-md border border-border bg-background px-3 text-sm text-foreground"
                    value={entry.typeId}
                    onChange={(e) => updateEntry(idx, "typeId", e.target.value)}
                  >
                    {minerals.map((m) => (
                      <option key={m.typeId} value={m.typeId}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                  <Input
                    className="w-32"
                    type="number"
                    min={1}
                    value={entry.quantity}
                    onChange={(e) => updateEntry(idx, "quantity", e.target.value)}
                    placeholder="Quantity"
                  />
                  <Button size="icon" variant="ghost" className="h-9 w-9 text-destructive" onClick={() => removeEntry(idx)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}

          {mineralEntries.length > 0 && (
            <Button
              onClick={handleSearch}
              disabled={loadingRec || !settings?.homeSystemId}
              className="w-full"
            >
              {loadingRec ? (
                <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Searching systems…</>
              ) : (
                "Find Mining Systems"
              )}
            </Button>
          )}
        </div>

        <div className="space-y-4">
          <h2 className="text-lg font-semibold text-foreground">
            Recommended Systems
            {settings?.homeSystemName && (
              <span className="text-sm font-normal text-muted-foreground ml-2">
                from {settings.homeSystemName}
              </span>
            )}
          </h2>

          {!searched ? (
            <div className="border border-dashed border-border rounded-lg p-8 text-center text-muted-foreground text-sm">
              Set mineral requirements and click Find to see nearby systems.
            </div>
          ) : loadingRec ? (
            <div className="flex items-center justify-center py-12 text-muted-foreground">
              <Loader2 className="h-5 w-5 animate-spin mr-2" />
              Scanning nearby systems…
            </div>
          ) : recommendations.length === 0 ? (
            <div className="border border-dashed border-border rounded-lg p-8 text-center text-muted-foreground text-sm">
              No systems found within 5 jumps with the required ore types.
            </div>
          ) : (
            <div className="space-y-2">
              {recommendations.map((sys) => (
                <SystemCard
                  key={sys.systemId}
                  system={sys}
                  onAssign={(ore) => handleAssign(sys, ore)}
                  assigning={createAssignment.isPending}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-foreground">
          Mining Queue
          {activeAssignments.length > 0 && (
            <Badge variant="outline" className="ml-2 text-xs">{activeAssignments.length}</Badge>
          )}
        </h2>

        {activeAssignments.length === 0 ? (
          <div className="border border-dashed border-border rounded-lg p-8 text-center text-muted-foreground text-sm">
            No active mining assignments. Use the system recommendations above to create one.
          </div>
        ) : (
          <div className="space-y-2">
            {activeAssignments.map((a) => (
              <AssignmentRow
                key={a.id}
                assignment={a}
                onUpdate={handleUpdate}
                onDelete={handleDelete}
              />
            ))}
          </div>
        )}

        {completedAssignments.length > 0 && (
          <details className="mt-4">
            <summary className="text-sm text-muted-foreground cursor-pointer hover:text-foreground">
              {completedAssignments.length} completed assignment{completedAssignments.length !== 1 ? "s" : ""}
            </summary>
            <div className="mt-2 space-y-2 opacity-60">
              {completedAssignments.map((a) => (
                <AssignmentRow
                  key={a.id}
                  assignment={a}
                  onUpdate={handleUpdate}
                  onDelete={handleDelete}
                />
              ))}
            </div>
          </details>
        )}
      </div>
    </div>
  );
}
