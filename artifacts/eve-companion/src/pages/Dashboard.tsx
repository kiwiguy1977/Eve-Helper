import { useGetDashboardOverview, useGetMe } from "@workspace/api-client-react";
import { formatIsk } from "@/lib/formatters";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Wallet, Factory, Globe, ArrowRightLeft, Users } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

export function Dashboard() {
  const { data: overview, isLoading } = useGetDashboardOverview();

  if (isLoading) {
    return (
      <div className="space-y-6">
        <h2 className="text-2xl font-bold tracking-tight">Operations Overview</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => <Skeleton key={i} className="h-32 w-full" />)}
        </div>
      </div>
    );
  }

  if (!overview) return null;

  const stats = [
    { label: "Total Corporate Wealth", value: formatIsk(overview.totalWalletBalance), icon: Wallet, color: "text-emerald-500" },
    { label: "Active Manufacturing", value: overview.totalActiveJobs.toString(), icon: Factory, color: "text-amber-500" },
    { label: "Active Market Orders", value: overview.totalActiveOrders.toString(), icon: ArrowRightLeft, color: "text-blue-500" },
    { label: "Active PI Colonies", value: overview.totalColonies.toString(), icon: Globe, color: "text-indigo-500" },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold tracking-tight uppercase text-primary border-b border-border pb-2 inline-block">Operations Overview</h2>
      </div>

      {/* Aggregate Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {stats.map((stat, i) => (
          <Card key={i} className="bg-card border-border">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-medium uppercase text-muted-foreground">
                {stat.label}
              </CardTitle>
              <stat.icon className={`h-4 w-4 ${stat.color}`} />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-mono font-bold">{stat.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Active Personnel */}
      <div>
        <h3 className="text-xl font-bold tracking-tight uppercase mb-4 flex items-center gap-2">
          <Users className="h-5 w-5 text-primary" /> Active Personnel
        </h3>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {overview.characters.map(char => (
            <div key={char.characterId} className="flex items-center gap-4 p-4 rounded-lg border border-border bg-card/50 hover:bg-card transition-colors">
              <img 
                src={char.portraitUrl || `https://images.evetech.net/characters/${char.characterId}/portrait?size=64`} 
                alt={char.characterName}
                className="w-12 h-12 rounded-full border border-primary/20"
              />
              <div className="flex-1 min-w-0">
                <h4 className="text-sm font-bold text-foreground truncate">{char.characterName}</h4>
                <div className="flex text-xs text-muted-foreground gap-3 mt-1">
                  <span>Corp ID: {char.corporationId}</span>
                  {char.allianceId && <span>Alliance ID: {char.allianceId}</span>}
                </div>
              </div>
              <div className="text-right">
                <div className="text-xs font-mono text-primary bg-primary/10 px-2 py-1 rounded">SEC STATUS {char.securityStatus?.toFixed(1) || "0.0"}</div>
              </div>
            </div>
          ))}
          {overview.characters.length === 0 && (
            <div className="col-span-full p-8 text-center text-muted-foreground border border-dashed border-border rounded-lg">
              No personnel assigned to this terminal. Navigate to Characters to authenticate capsuleers.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
