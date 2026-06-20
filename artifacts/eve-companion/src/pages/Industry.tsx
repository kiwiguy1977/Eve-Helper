import React, { useState } from "react";
import { 
  useGetIndustryJobs, getGetIndustryJobsQueryKey, 
  useGetIndustrySummary, getGetIndustrySummaryQueryKey,
  useGetIndustryJobHistory, getGetIndustryJobHistoryQueryKey,
  useListProjects, useListPlannedJobs, getListPlannedJobsQueryKey,
  useUpdatePlannedJobStatus, useGetShoppingList, getGetShoppingListQueryKey,
} from "@workspace/api-client-react";
import type { PlannedJob } from "@workspace/api-client-react";
import { CharacterSelector } from "@/components/CharacterSelector";
import { formatTimeRemaining, formatDateTime, getActivityName } from "@/lib/formatters";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Factory, Activity, Clock, CheckCircle2, AlertCircle, ShoppingCart, Play, PackageCheck, ChevronDown, ChevronRight, Copy, Check } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";

function formatIsk(n: number): string {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return n.toFixed(0);
}

function formatQty(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return n.toLocaleString();
}

const STATUS_CONFIG: Record<string, { label: string; className: string; Icon: React.FC<{ className?: string }> | null }> = {
  pending: { label: "Pending", className: "bg-secondary text-muted-foreground border-secondary", Icon: null },
  ready: { label: "Ready to Start", className: "bg-green-500/20 text-green-400 border-green-500/40", Icon: CheckCircle2 },
  started: { label: "In Progress", className: "bg-blue-500/20 text-blue-400 border-blue-500/40", Icon: Play },
  completed: { label: "Completed", className: "bg-muted text-muted-foreground/60 border-muted", Icon: PackageCheck },
};

function JobCard({ job, onStatusChange }: { job: PlannedJob; onStatusChange: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const updateStatus = useUpdatePlannedJobStatus();
  const { toast } = useToast();
  const config = STATUS_CONFIG[job.status] ?? STATUS_CONFIG["pending"];
  const { Icon: StatusIcon } = config;

  const deficitCount = job.materialSnapshot.filter((m) => m.available < m.needed).length;
  const hasDeficits = deficitCount > 0;

  const handleStatus = (newStatus: string) => {
    updateStatus.mutate(
      { jobId: job.id, data: { status: newStatus as "pending" | "ready" | "started" | "completed" } },
      {
        onSuccess: () => {
          toast({ title: `Job marked as ${newStatus}` });
          onStatusChange();
        },
        onError: () => toast({ title: "Failed to update status", variant: "destructive" }),
      }
    );
  };

  return (
    <Card className={`bg-card border ${job.status === "completed" ? "border-border/40 opacity-60" : "border-border"}`}>
      <CardContent className="p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="flex-1 min-w-0">
            <h4 className="font-bold text-sm leading-tight truncate" title={job.itemName}>{job.itemName}</h4>
            <div className="text-xs text-muted-foreground mt-0.5">
              ×{formatQty(job.quantity)} · {job.characterName}
              {job.stationName && <> · <span className="text-foreground/60 truncate">{job.stationName}</span></>}
            </div>
          </div>
          <Badge className={`text-[10px] px-1.5 py-0.5 border shrink-0 ${config.className}`}>
            {StatusIcon && <StatusIcon className="h-2.5 w-2.5 mr-1 inline" />}
            {config.label}
          </Badge>
        </div>

        {job.materialSnapshot.length > 0 && (
          <div>
            <button
              className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
              onClick={() => setExpanded((p) => !p)}
            >
              {expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
              Materials ({job.materialSnapshot.length})
              {hasDeficits && (
                <span className="ml-1 text-orange-400">· {deficitCount} deficit</span>
              )}
              {!hasDeficits && job.materialSnapshot.length > 0 && (
                <span className="ml-1 text-green-500">· all on hand</span>
              )}
            </button>
            {expanded && (
              <div className="mt-2 space-y-1 max-h-48 overflow-y-auto pr-1">
                {job.materialSnapshot.map((mat) => {
                  const deficit = mat.needed - mat.available;
                  const isOk = deficit <= 0;
                  return (
                    <div key={mat.typeId} className="flex items-center gap-2 text-xs">
                      <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${isOk ? "bg-green-500" : "bg-orange-400"}`} />
                      <span className="flex-1 truncate text-foreground/80">{mat.typeName}</span>
                      <span className={`tabular-nums shrink-0 ${isOk ? "text-muted-foreground" : "text-orange-400"}`}>
                        {formatQty(mat.available)}/{formatQty(mat.needed)}
                        {!isOk && <span className="ml-0.5">(-{formatQty(deficit)})</span>}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {job.status !== "completed" && (
          <div className="flex gap-2 pt-1">
            {(job.status === "pending" || job.status === "ready") && (
              <Button
                size="sm"
                variant="outline"
                className="h-7 text-xs flex-1 border-blue-500/40 text-blue-400 hover:bg-blue-500/10"
                disabled={updateStatus.isPending}
                onClick={() => handleStatus("started")}
              >
                <Play className="h-3 w-3 mr-1" /> Mark Started
              </Button>
            )}
            {job.status === "started" && (
              <Button
                size="sm"
                className="h-7 text-xs flex-1 bg-green-600 hover:bg-green-700"
                disabled={updateStatus.isPending}
                onClick={() => handleStatus("completed")}
              >
                <PackageCheck className="h-3 w-3 mr-1" /> Mark Completed
              </Button>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ShoppingListDialog({ projectId, open, onClose }: { projectId: string; open: boolean; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const { data, isLoading } = useGetShoppingList(projectId, {
    query: { enabled: open, queryKey: getGetShoppingListQueryKey(projectId) },
  });

  const handleCopy = () => {
    if (!data?.items) return;
    const text = data.items
      .map((item) => `${item.typeName} x${item.deficit.toLocaleString()}`)
      .join("\n");
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-2xl max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ShoppingCart className="h-5 w-5 text-primary" /> Shopping List
          </DialogTitle>
        </DialogHeader>
        {isLoading ? (
          <div className="space-y-2">
            {[1, 2, 3, 4].map((i) => <Skeleton key={i} className="h-10 w-full" />)}
          </div>
        ) : !data || data.items.length === 0 ? (
          <div className="flex items-center justify-center py-12">
            <div className="text-center text-muted-foreground">
              <CheckCircle2 className="h-10 w-10 mx-auto mb-2 text-green-500" />
              <p className="font-medium">All materials accounted for!</p>
              <p className="text-xs mt-1">No deficits found across active jobs.</p>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between text-sm pb-2 border-b border-border shrink-0">
              <span className="text-muted-foreground">{data.items.length} items needed</span>
              <span className="font-mono text-primary">~{formatIsk(data.totalEstimatedIsk)} ISK</span>
            </div>
            <div className="flex-1 overflow-y-auto min-h-0">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-background">
                  <tr className="border-b border-border text-muted-foreground">
                    <th className="text-left py-2 font-mono font-normal">Item</th>
                    <th className="text-right py-2 px-2 font-mono font-normal">Needed</th>
                    <th className="text-right py-2 px-2 font-mono font-normal">Have</th>
                    <th className="text-right py-2 px-2 font-mono font-normal text-orange-400">Buy</th>
                    <th className="text-right py-2 font-mono font-normal">Est. ISK</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/40">
                  {data.items.map((item) => (
                    <tr key={item.typeId} className="hover:bg-secondary/30">
                      <td className="py-1.5 pr-2 font-medium text-foreground/90">{item.typeName}</td>
                      <td className="py-1.5 px-2 text-right tabular-nums text-muted-foreground">{formatQty(item.totalNeeded)}</td>
                      <td className="py-1.5 px-2 text-right tabular-nums text-muted-foreground">{formatQty(item.totalAvailable)}</td>
                      <td className="py-1.5 px-2 text-right tabular-nums text-orange-400 font-medium">{formatQty(item.deficit)}</td>
                      <td className="py-1.5 pl-2 text-right tabular-nums text-muted-foreground">{formatIsk(item.estimatedIsk)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="pt-3 border-t border-border shrink-0">
              <Button variant="outline" className="w-full gap-2" onClick={handleCopy}>
                {copied ? <Check className="h-4 w-4 text-green-500" /> : <Copy className="h-4 w-4" />}
                {copied ? "Copied!" : "Copy for Jita (plain text)"}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function PlannedJobsTab() {
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [shoppingListOpen, setShoppingListOpen] = useState(false);
  const queryClient = useQueryClient();

  const { data: projects = [], isLoading: isLoadingProjects } = useListProjects();
  const { data: plannedJobs = [], isLoading: isLoadingJobs } = useListPlannedJobs(selectedProjectId!, {
    query: { enabled: !!selectedProjectId, queryKey: getListPlannedJobsQueryKey(selectedProjectId!) },
  });

  const activeJobs = plannedJobs.filter((j) => j.status !== "completed");
  const completedJobs = plannedJobs.filter((j) => j.status === "completed");

  const refresh = () => {
    if (selectedProjectId) {
      queryClient.invalidateQueries({ queryKey: getListPlannedJobsQueryKey(selectedProjectId) });
    }
  };

  if (isLoadingProjects) return <Skeleton className="h-40 w-full" />;

  if (projects.length === 0) {
    return (
      <div className="p-12 text-center text-muted-foreground border border-dashed border-border rounded-lg">
        No production projects yet. Create one in the <span className="text-primary font-medium">Planner</span> section.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <Select value={selectedProjectId ?? ""} onValueChange={(v) => setSelectedProjectId(v || null)}>
          <SelectTrigger className="w-72">
            <SelectValue placeholder="Select a project…" />
          </SelectTrigger>
          <SelectContent>
            {projects.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.name}
                <span className="text-muted-foreground ml-2 text-xs">({p.productName})</span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {selectedProjectId && (
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 border-yellow-400/40 text-yellow-400 hover:bg-yellow-400/10"
            onClick={() => setShoppingListOpen(true)}
          >
            <ShoppingCart className="h-3.5 w-3.5" /> Shopping List
          </Button>
        )}
      </div>

      {!selectedProjectId ? (
        <div className="p-8 text-center text-muted-foreground border border-border bg-card rounded-lg">
          Select a project to view its planned jobs.
        </div>
      ) : isLoadingJobs ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-32 w-full" />)}
        </div>
      ) : plannedJobs.length === 0 ? (
        <div className="p-8 text-center text-muted-foreground border border-dashed border-border rounded-lg">
          <Factory className="h-8 w-8 mx-auto mb-2 text-muted-foreground/40" />
          <p className="font-medium">No planned jobs for this project</p>
          <p className="text-xs mt-1">Open the project in the Planner and click "Generate Industry Tasks".</p>
        </div>
      ) : (
        <div className="space-y-6">
          {activeJobs.length > 0 && (() => {
            // Group active jobs by character for clearer per-character views
            const byChar = new Map<string, typeof activeJobs>();
            for (const job of activeJobs) {
              const key = job.characterName;
              if (!byChar.has(key)) byChar.set(key, []);
              byChar.get(key)!.push(job);
            }
            const isMultiChar = byChar.size > 1;
            return (
              <div className="space-y-5">
                {[...byChar.entries()].map(([charName, charJobs]) => (
                  <div key={charName}>
                    {isMultiChar && (
                      <h3 className="text-xs font-mono uppercase text-muted-foreground mb-2 tracking-wider flex items-center gap-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-blue-400 inline-block" />
                        {charName}
                        <span className="text-border">·</span>
                        {charJobs.length} active
                      </h3>
                    )}
                    {!isMultiChar && (
                      <h3 className="text-xs font-mono uppercase text-muted-foreground mb-3 tracking-wider">
                        Active Jobs ({activeJobs.length})
                      </h3>
                    )}
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                      {charJobs.map((job) => (
                        <JobCard key={job.id} job={job} onStatusChange={refresh} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            );
          })()}
          {completedJobs.length > 0 && (
            <div>
              <h3 className="text-xs font-mono uppercase text-muted-foreground mb-3 tracking-wider">
                Completed ({completedJobs.length})
              </h3>
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                {completedJobs.map((job) => (
                  <JobCard key={job.id} job={job} onStatusChange={refresh} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {selectedProjectId && (
        <ShoppingListDialog
          projectId={selectedProjectId}
          open={shoppingListOpen}
          onClose={() => setShoppingListOpen(false)}
        />
      )}
    </div>
  );
}

export function Industry() {
  const [characterId, setCharacterId] = useState<number | null>(null);

  const { data: jobs, isLoading: isLoadingJobs } = useGetIndustryJobs(characterId as number, {
    query: { enabled: !!characterId, queryKey: getGetIndustryJobsQueryKey(characterId as number) }
  });

  const { data: history, isLoading: isLoadingHistory } = useGetIndustryJobHistory(characterId as number, {
    query: { enabled: !!characterId, queryKey: getGetIndustryJobHistoryQueryKey(characterId as number) }
  });

  const { data: summary, isLoading: isLoadingSummary } = useGetIndustrySummary(characterId as number, {
    query: { enabled: !!characterId, queryKey: getGetIndustrySummaryQueryKey(characterId as number) }
  });

  const calculateProgress = (start: string, end: string) => {
    const s = new Date(start).getTime();
    const e = new Date(end).getTime();
    const n = new Date().getTime();
    if (n >= e) return 100;
    if (n <= s) return 0;
    return Math.max(0, Math.min(100, ((n - s) / (e - s)) * 100));
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-end border-b border-border pb-2">
        <h2 className="text-2xl font-bold tracking-tight uppercase text-primary flex items-center gap-2">
          <Factory className="h-6 w-6" /> Industry Operations
        </h2>
      </div>

      <Tabs defaultValue="active" className="w-full">
        <TabsList className="bg-card border border-border mb-4">
          <TabsTrigger value="active" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
            <Activity className="w-4 h-4 mr-2" /> Active Jobs
          </TabsTrigger>
          <TabsTrigger value="history" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
            <Clock className="w-4 h-4 mr-2" /> History
          </TabsTrigger>
          <TabsTrigger value="planned" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
            <PackageCheck className="w-4 h-4 mr-2" /> Planned Jobs
          </TabsTrigger>
        </TabsList>

        <TabsContent value="active" className="space-y-4">
          <div className="flex justify-end">
            <CharacterSelector selectedId={characterId} onSelect={setCharacterId} />
          </div>

          {!characterId ? (
            <div className="p-12 text-center text-muted-foreground border border-dashed border-border rounded-lg">
              Please select a character to view industry jobs.
            </div>
          ) : (
            <>
              {isLoadingSummary ? (
                <Skeleton className="h-24 w-full" />
              ) : summary && (
                <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                  <div className="bg-card border border-border p-4 rounded text-center">
                    <div className="text-xs text-muted-foreground uppercase">Active Jobs</div>
                    <div className="text-2xl font-mono font-bold text-primary">{summary.activeJobs}</div>
                  </div>
                  <div className="bg-card border border-border p-4 rounded text-center">
                    <div className="text-xs text-muted-foreground uppercase text-amber-500">Completing &lt;24h</div>
                    <div className="text-2xl font-mono font-bold text-amber-500">{summary.completingWithin24h}</div>
                  </div>
                  <div className="bg-card border border-border p-4 rounded text-center">
                    <div className="text-xs text-muted-foreground uppercase">Mfg Slots</div>
                    <div className="text-2xl font-mono font-bold">{summary.manufacturingSlots}</div>
                  </div>
                  <div className="bg-card border border-border p-4 rounded text-center">
                    <div className="text-xs text-muted-foreground uppercase">Research Slots</div>
                    <div className="text-2xl font-mono font-bold">{summary.researchSlots}</div>
                  </div>
                  <div className="bg-card border border-border p-4 rounded text-center">
                    <div className="text-xs text-muted-foreground uppercase">Reactions</div>
                    <div className="text-2xl font-mono font-bold">{summary.reactionJobs || 0}</div>
                  </div>
                </div>
              )}

              {isLoadingJobs ? (
                <div className="space-y-4">
                  {[1, 2, 3].map(i => <Skeleton key={i} className="h-32 w-full" />)}
                </div>
              ) : !jobs || jobs.length === 0 ? (
                <div className="p-8 text-center text-muted-foreground border border-border bg-card rounded-lg">
                  No active industry jobs for this character.
                </div>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                  {jobs.map((job) => {
                    const progress = calculateProgress(job.startDate, job.endDate);
                    const isReady = progress >= 100;
                    return (
                      <Card key={job.jobId} className={`bg-card border ${isReady ? 'border-green-500/50' : 'border-border'} relative overflow-hidden`}>
                        {isReady && <div className="absolute top-0 left-0 w-1 h-full bg-green-500" />}
                        <CardContent className="p-4">
                          <div className="flex justify-between items-start mb-3">
                            <div className="flex-1">
                              <div className="text-xs font-mono text-primary mb-1 uppercase tracking-wider">{getActivityName(job.activityId)}</div>
                              <h4 className="font-bold text-foreground text-sm lg:text-base leading-tight truncate" title={job.productTypeName || job.blueprintTypeName}>
                                {job.productTypeName || job.blueprintTypeName}
                              </h4>
                              <div className="text-xs text-muted-foreground mt-1 truncate max-w-sm">{job.locationName}</div>
                            </div>
                            <div className="text-right pl-2">
                              <Badge variant={isReady ? "default" : "outline"} className={isReady ? "bg-green-500 hover:bg-green-600" : ""}>
                                {isReady ? "READY TO DELIVER" : "ACTIVE"}
                              </Badge>
                              <div className="text-xs font-mono mt-2">RUNS: {job.runs}</div>
                            </div>
                          </div>
                          <div className="space-y-2 mt-4 pt-4 border-t border-border">
                            <div className="flex justify-between text-xs font-mono">
                              <span className="text-muted-foreground">PROGRESS</span>
                              <span className={isReady ? "text-green-500 font-bold" : "text-primary"}>
                                {isReady ? "COMPLETED" : formatTimeRemaining(job.endDate)}
                              </span>
                            </div>
                            <Progress value={progress} className={`h-1.5 ${isReady ? '[&>div]:bg-green-500' : '[&>div]:bg-primary'}`} />
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </TabsContent>

        <TabsContent value="history" className="space-y-4">
          <div className="flex justify-end">
            <CharacterSelector selectedId={characterId} onSelect={setCharacterId} />
          </div>
          {!characterId ? (
            <div className="p-12 text-center text-muted-foreground border border-dashed border-border rounded-lg">
              Please select a character to view job history.
            </div>
          ) : (
            <Card className="bg-card border-border overflow-hidden">
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-left">
                    <thead className="text-xs text-muted-foreground uppercase bg-secondary/50 border-b border-border">
                      <tr>
                        <th className="px-4 py-3 font-mono font-normal">Activity</th>
                        <th className="px-4 py-3 font-mono font-normal">Product</th>
                        <th className="px-4 py-3 font-mono font-normal text-right">Runs</th>
                        <th className="px-4 py-3 font-mono font-normal">Status</th>
                        <th className="px-4 py-3 font-mono font-normal text-right">End Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {isLoadingHistory ? (
                        <tr><td colSpan={5} className="p-4"><Skeleton className="h-8 w-full" /></td></tr>
                      ) : !history || history.length === 0 ? (
                        <tr><td colSpan={5} className="p-8 text-center text-muted-foreground">No historical records found.</td></tr>
                      ) : (
                        history.map((job) => (
                          <tr key={job.jobId} className="hover:bg-secondary/30 transition-colors">
                            <td className="px-4 py-3">
                              <span className="text-xs font-mono bg-secondary px-2 py-1 rounded">
                                {getActivityName(job.activityId)}
                              </span>
                            </td>
                            <td className="px-4 py-3 font-medium text-foreground truncate max-w-[200px]" title={job.productTypeName || job.blueprintTypeName}>
                              {job.productTypeName || job.blueprintTypeName}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-muted-foreground">{job.runs}</td>
                            <td className="px-4 py-3">
                              {job.status === "delivered" ? (
                                <span className="flex items-center text-xs text-green-500 gap-1"><CheckCircle2 className="w-3 h-3"/> Delivered</span>
                              ) : job.status === "cancelled" ? (
                                <span className="flex items-center text-xs text-destructive gap-1"><AlertCircle className="w-3 h-3"/> Cancelled</span>
                              ) : (
                                <span className="text-xs text-muted-foreground uppercase">{job.status}</span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right font-mono text-muted-foreground text-xs">{formatDateTime(job.endDate)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="planned">
          <PlannedJobsTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}
