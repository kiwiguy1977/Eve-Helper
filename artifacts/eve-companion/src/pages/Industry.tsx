import React, { useState } from "react";
import { 
  useGetIndustryJobs, getGetIndustryJobsQueryKey, 
  useGetIndustrySummary, getGetIndustrySummaryQueryKey,
  useGetIndustryJobHistory, getGetIndustryJobHistoryQueryKey
} from "@workspace/api-client-react";
import { CharacterSelector } from "@/components/CharacterSelector";
import { formatTimeRemaining, formatDateTime, getActivityName } from "@/lib/formatters";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Factory, Activity, Clock, FileText, CheckCircle2, AlertCircle } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";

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
        <CharacterSelector selectedId={characterId} onSelect={setCharacterId} />
      </div>

      {!characterId ? (
        <div className="p-12 text-center text-muted-foreground border border-dashed border-border rounded-lg">
          Please select a character to view industry jobs.
        </div>
      ) : (
        <>
          {/* Summary Panel */}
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

          <Tabs defaultValue="active" className="w-full">
            <TabsList className="bg-card border border-border mb-4">
              <TabsTrigger value="active" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                <Activity className="w-4 h-4 mr-2" /> Active Jobs
              </TabsTrigger>
              <TabsTrigger value="history" className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground">
                <Clock className="w-4 h-4 mr-2" /> History
              </TabsTrigger>
            </TabsList>

            <TabsContent value="active" className="space-y-4">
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
            </TabsContent>

            <TabsContent value="history">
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
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
}
