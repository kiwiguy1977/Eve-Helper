import React from "react";
import { useParams } from "wouter";
import { useGetColonyLayout, getGetColonyLayoutQueryKey } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowLeft, Cpu, Settings, Activity } from "lucide-react";
import { Link, useLocation } from "wouter";
import { formatTimeRemaining, formatDateTime } from "@/lib/formatters";

export function PIDetail() {
  const params = useParams();
  const [location] = useLocation();
  
  // Parse characterId from search params since it's needed for the query
  const searchParams = new URLSearchParams(window.location.search);
  const characterIdStr = searchParams.get("char");
  const characterId = characterIdStr ? parseInt(characterIdStr, 10) : null;
  const planetId = params.planetId ? parseInt(params.planetId, 10) : null;

  const { data: layout, isLoading } = useGetColonyLayout(
    characterId as number, 
    planetId as number, 
    {
      query: {
        enabled: !!characterId && !!planetId,
        queryKey: getGetColonyLayoutQueryKey(characterId as number, planetId as number)
      }
    }
  );

  if (!characterId || !planetId) {
    return <div className="p-8 text-destructive">Missing character or planet context.</div>;
  }

  if (isLoading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-[400px] w-full" />
      </div>
    );
  }

  if (!layout) {
    return <div className="p-8 text-muted-foreground">Colony layout not found.</div>;
  }

  // Group pins by category for display
  const extractors = layout.pins.filter(p => p.extractorDetails);
  const others = layout.pins.filter(p => !p.extractorDetails);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4 border-b border-border pb-4">
        <Link href="/pi">
          <button className="p-2 bg-secondary hover:bg-secondary/80 text-foreground rounded transition-colors">
            <ArrowLeft className="w-5 h-5" />
          </button>
        </Link>
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-primary">{layout.planetName}</h2>
          <p className="text-sm text-muted-foreground font-mono">PLANET ID: {layout.planetId}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Extractors Panel */}
        <div className="lg:col-span-2 space-y-4">
          <h3 className="text-lg font-bold tracking-tight uppercase flex items-center gap-2 text-foreground">
            <Activity className="w-5 h-5" /> Extraction Units
          </h3>
          
          <div className="space-y-3">
            {extractors.length === 0 ? (
              <div className="p-6 bg-card border border-dashed border-border text-muted-foreground text-sm rounded">
                No extraction units found.
              </div>
            ) : extractors.map(pin => (
              <div key={pin.pinId} className="bg-card border border-border rounded flex flex-col overflow-hidden">
                <div className="p-3 bg-secondary/50 border-b border-border flex justify-between items-center">
                  <div className="font-bold text-sm text-primary flex items-center gap-2">
                    <Cpu className="w-4 h-4" /> {pin.typeName}
                  </div>
                  <div className="text-xs font-mono text-muted-foreground">ID: {pin.pinId}</div>
                </div>
                <div className="p-4 grid grid-cols-2 md:grid-cols-4 gap-4 bg-card">
                  <div>
                    <div className="text-[10px] uppercase text-muted-foreground font-mono">Product</div>
                    <div className="text-sm font-medium">{pin.extractorDetails?.productTypeName || "None"}</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase text-muted-foreground font-mono">Cycle Time</div>
                    <div className="text-sm font-medium">{pin.extractorDetails?.cycleTime ? `${pin.extractorDetails.cycleTime}s` : "-"}</div>
                  </div>
                  <div className="md:col-span-2">
                    <div className="text-[10px] uppercase text-muted-foreground font-mono">Expiry</div>
                    <div className={`text-sm font-mono font-bold ${!pin.extractorDetails?.expiryTime ? "text-muted-foreground" : (new Date(pin.extractorDetails.expiryTime) < new Date() ? "text-destructive" : "text-green-500")}`}>
                      {pin.extractorDetails?.expiryTime ? formatTimeRemaining(pin.extractorDetails.expiryTime) : "Not Active"}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Infrastructure Panel */}
        <div className="space-y-4">
          <h3 className="text-lg font-bold tracking-tight uppercase flex items-center gap-2 text-foreground">
            <Settings className="w-5 h-5" /> Infrastructure
          </h3>
          
          <div className="bg-card border border-border rounded overflow-hidden">
            <div className="divide-y divide-border">
              {others.map(pin => (
                <div key={pin.pinId} className="p-3 flex justify-between items-center hover:bg-secondary/50 transition-colors">
                  <div className="text-sm font-medium">{pin.typeName}</div>
                  <div className="text-xs text-muted-foreground font-mono">L/L: {pin.latitude.toFixed(2)}, {pin.longitude.toFixed(2)}</div>
                </div>
              ))}
              {others.length === 0 && (
                <div className="p-4 text-center text-sm text-muted-foreground">No other structures found.</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
