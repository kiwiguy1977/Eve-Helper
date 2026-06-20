import React, { useState, useCallback, useEffect } from "react";
import { useLocation, useSearch } from "wouter";
import { Pickaxe, Plus, Trash2, CheckCircle2, ChevronDown, ChevronRight, Loader2, AlertTriangle, User, TrendingUp } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetMineralList,
  useGetMiningRecommendations,
  useListMiningAssignments,
  useCreateMiningAssignment,
  useUpdateMiningAssignment,
  useDeleteMiningAssignment,
  useGetSettings,
  useListCharacters,
  useListProjects,
  getGetMiningRecommendationsQueryKey,
  getGetProjectQueryKey,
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

interface AssignTarget {
  system: MiningSystemRecommendation;
  ore: OreRecommendation;
}

const STATUS_COLORS: Record<string, string> = {
  planned: "bg-muted text-muted-foreground",
  active: "bg-blue-500/20 text-blue-400 border-blue-500/30",
  complete: "bg-green-500/20 text-green-400 border-green-500/30",
};

const ORE_BAND_LABEL: Record<string, string> = {
  highsec: "Highsec belts",
  lowsec: "Lowsec belts · moon fields",
  nullsec: "Nullsec belts · moon fields · anomalies",
};

function secBand(sec: number): string {
  if (sec >= 0.5) return "highsec";
  if (sec >= 0.1) return "lowsec";
  return "nullsec";
}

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
  const band = secBand(system.secStatus);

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
        <div className="border-t border-border">
          <div className="px-4 py-1.5 text-xs text-muted-foreground bg-secondary/30">
            {ORE_BAND_LABEL[band]}
          </div>
          <div className="divide-y divide-border">
            {system.ores.map((ore) => {
              const mineralBuyTotal = Math.round(ore.mineralBuyPrice * ore.mineralPerHour);
              const hasPrice = ore.iskPerUnit > 0;
              const mineBuyRatio = ore.iskPerHour > 0 && mineralBuyTotal > 0
                ? mineralBuyTotal / ore.iskPerHour
                : null;
              return (
              <div key={`${ore.oreTypeId}-${ore.mineralTypeId}`} className="px-4 py-3 flex items-start gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium text-foreground">{ore.oreName}</span>
                    <span className="text-xs text-muted-foreground">→ {ore.mineralName}</span>
                    {hasPrice && (
                      <span className="text-xs text-muted-foreground font-mono">
                        {ore.iskPerUnit.toLocaleString(undefined, { maximumFractionDigits: 2 })} ISK/unit
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground mt-0.5">
                    {ore.mineralPerHour.toLocaleString()} {ore.mineralName}/hr · {ore.unitsPerHour.toLocaleString()} units/hr · {ore.hoursNeeded}h needed
                  </div>
                  {hasPrice && (
                    <div className="flex items-center gap-3 mt-1 flex-wrap">
                      <span className="text-xs text-amber-400 font-mono">
                        ≈ {ore.iskPerHour.toLocaleString()} ISK/hr
                      </span>
                      {ore.sessionIsk > 0 && (
                        <span className="text-xs text-primary font-mono font-medium">
                          Session: {ore.sessionIsk.toLocaleString()} ISK
                        </span>
                      )}
                      {mineBuyRatio !== null && ore.mineralBuyPrice > 0 && (
                        <span
                          className={`flex items-center gap-0.5 text-xs font-mono ${
                            mineBuyRatio >= 1 ? "text-green-400" : "text-red-400"
                          }`}
                          title={`Mineral market value: ${mineralBuyTotal.toLocaleString()} ISK/hr · Raw ore sell: ${ore.iskPerHour.toLocaleString()} ISK/hr`}
                        >
                          <TrendingUp className="h-3 w-3" />
                          Mine vs buy: {mineBuyRatio.toFixed(2)}×
                          {mineBuyRatio >= 1
                            ? ` (refining nets more than selling raw ore)`
                            : ` (selling raw ore earns more)`}
                        </span>
                      )}
                    </div>
                  )}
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
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export function CompleteDialog({
  assignment,
  onConfirm,
  onCancel,
}: {
  assignment: MiningAssignment;
  onConfirm: (quantityDone: number) => void;
  onCancel: () => void;
}) {
  const defaultQty = (assignment.quantityDone ?? 0) > 0 ? assignment.quantityDone! : assignment.quantityTarget;
  const [qty, setQty] = useState(String(defaultQty));

  const handleConfirm = () => {
    const n = parseInt(qty, 10);
    if (!n || n < 1) return;
    onConfirm(n);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={onCancel}>
      <div
        className="bg-background border border-border rounded-xl p-6 w-full max-w-sm space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <h3 className="font-semibold text-foreground">Mark as Complete</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            {assignment.oreName} → {assignment.mineralName} in {assignment.systemName}
          </p>
          {assignment.projectId && (
            <p className="text-xs text-blue-400 mt-1">
              This will add the quantity to your project's BOM inventory.
            </p>
          )}
        </div>

        <div className="space-y-1">
          <label className="text-xs text-muted-foreground">
            Quantity mined ({assignment.mineralName})
          </label>
          <Input
            type="number"
            min={1}
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            className="w-full"
            autoFocus
            onKeyDown={(e) => { if (e.key === "Enter") handleConfirm(); }}
          />
          <p className="text-xs text-muted-foreground">
            Target: {assignment.quantityTarget.toLocaleString()} units
          </p>
        </div>

        <div className="flex gap-2 pt-1">
          <Button variant="outline" className="flex-1" onClick={onCancel}>
            Cancel
          </Button>
          <Button className="flex-1" onClick={handleConfirm}>
            <CheckCircle2 className="h-4 w-4 mr-1.5" />
            Complete
          </Button>
        </div>
      </div>
    </div>
  );
}

export function AssignmentRow({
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
  const [showCompleteDialog, setShowCompleteDialog] = useState(false);

  const handleQtyBlur = () => {
    setEditQty(false);
    const qty = parseInt(localQty, 10);
    if (!isNaN(qty) && qty !== assignment.quantityDone) {
      onUpdate(assignment.id, assignment.status, qty);
    }
  };

  return (
    <>
      {showCompleteDialog && (
        <CompleteDialog
          assignment={assignment}
          onConfirm={(qty) => {
            setShowCompleteDialog(false);
            onUpdate(assignment.id, "complete", qty);
          }}
          onCancel={() => setShowCompleteDialog(false)}
        />
      )}
      <div className="flex items-center gap-3 py-3 px-4 border border-border rounded-lg">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-sm font-medium text-foreground">{assignment.oreName}</span>
            <span className="text-xs text-muted-foreground">→ {assignment.mineralName}</span>
            <span className="text-xs text-muted-foreground">in {assignment.systemName}</span>
            {assignment.characterName && (
              <span className="text-xs text-muted-foreground flex items-center gap-0.5">
                <User className="h-3 w-3" />{assignment.characterName}
              </span>
            )}
            <Badge
              variant="outline"
              className={`text-xs border ${STATUS_COLORS[assignment.status] ?? ""}`}
            >
              {assignment.status}
            </Badge>
          </div>
          <div className="mt-1.5 space-y-1">
            <ProgressBar done={assignment.quantityDone} total={assignment.quantityTarget} />
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              {editQty ? (
                <input
                  className="w-24 bg-background border border-border rounded px-1 py-0.5 text-xs text-foreground"
                  value={localQty}
                  autoFocus
                  onChange={(e) => setLocalQty(e.target.value)}
                  onBlur={handleQtyBlur}
                  onKeyDown={(e) => { if (e.key === "Enter") handleQtyBlur(); }}
                />
              ) : (
                <button
                  className="hover:text-foreground underline-offset-2 hover:underline cursor-pointer"
                  onClick={() => { setLocalQty(String(assignment.quantityDone)); setEditQty(true); }}
                >
                  {assignment.quantityDone.toLocaleString()}
                </button>
              )}
              <span>/ {assignment.quantityTarget.toLocaleString()} units</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 flex-shrink-0">
          {assignment.status === "planned" && (
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7 text-blue-400 hover:text-blue-300"
              title="Mark active"
              onClick={() => onUpdate(assignment.id, "active")}
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          )}
          {assignment.status !== "complete" && (
            <Button
              size="icon"
              variant="ghost"
              className="h-7 w-7 text-green-400 hover:text-green-300"
              title="Mark complete"
              onClick={() => setShowCompleteDialog(true)}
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
    </>
  );
}

function AssignDialog({
  target,
  mineralEntries,
  projectId,
  onConfirm,
  onCancel,
}: {
  target: AssignTarget;
  mineralEntries: MineralEntry[];
  projectId: string | null;
  onConfirm: (characterId: number | null, characterName: string | null, quantityTarget: number) => void;
  onCancel: () => void;
}) {
  const { data: characters = [] } = useListCharacters();
  const { ore, system } = target;

  const defaultQty = mineralEntries.find((e) => e.typeId === ore.mineralTypeId);
  const [quantity, setQuantity] = useState(defaultQty?.quantity ?? "10000");
  const [selectedCharId, setSelectedCharId] = useState<string>(characters[0] ? String(characters[0].characterId) : "");

  useEffect(() => {
    if (characters.length && !selectedCharId) {
      setSelectedCharId(String(characters[0].characterId));
    }
  }, [characters, selectedCharId]);

  const selectedChar = characters.find((c) => String(c.characterId) === selectedCharId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60" onClick={onCancel}>
      <div
        className="bg-background border border-border rounded-xl p-6 w-full max-w-sm space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <h3 className="font-semibold text-foreground">Assign Mining Task</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            {ore.oreName} → {ore.mineralName} in {system.systemName}
          </p>
          {projectId && (
            <p className="text-xs text-blue-400 mt-1">Linked to project · BOM will update on completion</p>
          )}
        </div>

        <div className="space-y-3">
          {characters.length > 0 && (
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground">Assigned character</label>
              <select
                className="w-full h-9 rounded-md border border-border bg-background px-3 text-sm text-foreground"
                value={selectedCharId}
                onChange={(e) => setSelectedCharId(e.target.value)}
              >
                <option value="">— None (unassigned) —</option>
                {characters.map((c) => (
                  <option key={c.characterId} value={String(c.characterId)}>
                    {c.characterName}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">
              Target quantity ({ore.mineralName})
            </label>
            <Input
              type="number"
              min={1}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="w-full"
            />
            {ore.hoursNeeded > 0 && (
              <p className="text-xs text-muted-foreground">
                ~{ore.hoursNeeded}h with a Retriever-class ship
              </p>
            )}
          </div>
        </div>

        <div className="flex gap-2 pt-1">
          <Button variant="outline" className="flex-1" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            className="flex-1"
            onClick={() => {
              const qty = parseInt(quantity, 10);
              if (!qty || qty < 1) return;
              onConfirm(
                selectedChar ? selectedChar.characterId : null,
                selectedChar ? selectedChar.characterName : null,
                qty
              );
            }}
          >
            Create Assignment
          </Button>
        </div>
      </div>
    </div>
  );
}

export function Mining() {
  const [, setLocation] = useLocation();
  const search = useSearch();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: settings } = useGetSettings();
  const { data: minerals = [] } = useGetMineralList();

  const [mineralEntries, setMineralEntries] = useState<MineralEntry[]>([]);
  const [urlParamsApplied, setUrlParamsApplied] = useState(false);
  const [projectId, setProjectId] = useState<string | null>(null);

  useEffect(() => {
    if (urlParamsApplied || !minerals.length) return;
    const params = new URLSearchParams(search);
    const mineralsParam = params.get("minerals");
    const pid = params.get("projectId");
    if (pid) setProjectId(pid);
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

  const [assignTarget, setAssignTarget] = useState<AssignTarget | null>(null);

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

  const handleConfirmAssign = useCallback(
    async (
      system: MiningSystemRecommendation,
      ore: OreRecommendation,
      characterId: number | null,
      characterName: string | null,
      quantityTarget: number
    ) => {
      await createAssignment.mutateAsync({
        data: {
          projectId: projectId ?? undefined,
          characterId: characterId ?? undefined,
          characterName: characterName ?? undefined,
          systemId: system.systemId,
          systemName: system.systemName,
          oreTypeId: ore.oreTypeId,
          oreName: ore.oreName,
          mineralTypeId: ore.mineralTypeId,
          mineralName: ore.mineralName,
          quantityTarget,
        },
      });
      setAssignTarget(null);
      await refetchAssignments();
      const charSuffix = characterName ? ` for ${characterName}` : "";
      toast({ title: "Assignment created", description: `Mining ${ore.oreName} in ${system.systemName}${charSuffix}` });
    },
    [projectId, createAssignment, refetchAssignments, toast]
  );

  const handleUpdate = useCallback(
    async (id: string, status: string, quantityDone?: number) => {
      await updateAssignment.mutateAsync({ id, data: { status: status as "planned" | "active" | "complete", quantityDone } });
      await refetchAssignments();
      if (status === "complete") {
        const completed = assignments.find((a) => a.id === id);
        if (completed?.projectId) {
          queryClient.invalidateQueries({ queryKey: getGetProjectQueryKey(completed.projectId) });
        }
      }
    },
    [updateAssignment, refetchAssignments, assignments, queryClient]
  );

  const handleDelete = useCallback(
    async (id: string) => {
      await deleteAssignment.mutateAsync({ id });
      await refetchAssignments();
    },
    [deleteAssignment, refetchAssignments]
  );

  const { data: projects = [] } = useListProjects();

  const projectNameMap = new Map<string, string>(projects.map((p) => [p.id, p.name]));

  const activeAssignments = assignments.filter((a) => a.status !== "complete");
  const completedAssignments = assignments.filter((a) => a.status === "complete");

  const groupedActive: Map<string | null, MiningAssignment[]> = new Map();
  for (const a of activeAssignments) {
    const key = a.projectId ?? null;
    const group = groupedActive.get(key) ?? [];
    group.push(a);
    groupedActive.set(key, group);
  }

  const groupedCompleted: Map<string | null, MiningAssignment[]> = new Map();
  for (const a of completedAssignments) {
    const key = a.projectId ?? null;
    const group = groupedCompleted.get(key) ?? [];
    group.push(a);
    groupedCompleted.set(key, group);
  }

  const allProjectKeys = [...new Set([...groupedActive.keys(), ...groupedCompleted.keys()])];

  return (
    <div className="space-y-8">
      {assignTarget && (
        <AssignDialog
          target={assignTarget}
          mineralEntries={mineralEntries}
          projectId={projectId}
          onConfirm={(charId, charName, qty) =>
            handleConfirmAssign(assignTarget.system, assignTarget.ore, charId, charName, qty)
          }
          onCancel={() => setAssignTarget(null)}
        />
      )}

      <div>
        <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
          <Pickaxe className="h-6 w-6 text-primary" />
          Mining Planner
        </h1>
        <p className="text-muted-foreground text-sm mt-1">
          Plan asteroid belt mining to source raw minerals for your production projects.
        </p>
        {projectId && (
          <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-500/10 border border-blue-500/20 text-blue-400 text-xs">
            <Pickaxe className="h-3 w-3" />
            Linked to project — completing assignments will update BOM inventory automatically
          </div>
        )}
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
                  onAssign={(ore) => setAssignTarget({ system: sys, ore })}
                  assigning={createAssignment.isPending}
                />
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="space-y-6">
        <h2 className="text-lg font-semibold text-foreground">
          Mining Queue
          {activeAssignments.length > 0 && (
            <Badge variant="outline" className="ml-2 text-xs">{activeAssignments.length}</Badge>
          )}
        </h2>

        {allProjectKeys.length === 0 ? (
          <div className="border border-dashed border-border rounded-lg p-8 text-center text-muted-foreground text-sm">
            No active mining assignments. Use the system recommendations above to create one.
          </div>
        ) : (
          allProjectKeys.map((pid) => {
            const active = groupedActive.get(pid) ?? [];
            const completed = groupedCompleted.get(pid) ?? [];
            const projectName = pid ? (projectNameMap.get(pid) ?? "Unknown Project") : null;
            return (
              <div key={pid ?? "__unlinked"} className="space-y-2">
                <div className="flex items-center gap-2">
                  {projectName ? (
                    <>
                      <Pickaxe className="h-3.5 w-3.5 text-primary/60" />
                      <span className="text-sm font-medium text-foreground">{projectName}</span>
                      <Badge variant="outline" className="text-xs border-primary/30 text-primary/70">project</Badge>
                    </>
                  ) : (
                    <span className="text-sm font-medium text-muted-foreground">Unlinked Assignments</span>
                  )}
                  {active.length > 0 && (
                    <Badge variant="outline" className="text-xs">{active.length}</Badge>
                  )}
                </div>

                {active.length > 0 && (
                  <div className="space-y-2">
                    {active.map((a) => (
                      <AssignmentRow
                        key={a.id}
                        assignment={a}
                        onUpdate={handleUpdate}
                        onDelete={handleDelete}
                      />
                    ))}
                  </div>
                )}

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
                          onUpdate={handleUpdate}
                          onDelete={handleDelete}
                        />
                      ))}
                    </div>
                  </details>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
