import React, { useState } from "react";
import { useGetPiColonies, getGetPiColoniesQueryKey, useGetPiSummary, getGetPiSummaryQueryKey } from "@workspace/api-client-react";
import { CharacterSelector } from "@/components/CharacterSelector";
import { formatDateTime, getPlanetTypeColor } from "@/lib/formatters";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Globe, AlertTriangle, Factory, Cpu } from "lucide-react";
import { Link } from "wouter";

export function PI() {
  const [characterId, setCharacterId] = useState<number | null>(null);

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
        <CharacterSelector selectedId={characterId} onSelect={setCharacterId} />
      </div>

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
    </div>
  );
}
