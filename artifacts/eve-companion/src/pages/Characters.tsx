import React, { useState } from "react";
import {
  useListCharacters,
  useRemoveCharacter,
  getListCharactersQueryKey,
  useGetCharacterImplants,
  getGetCharacterImplantsQueryKey,
  useGetCharacterClones,
  getGetCharacterClonesQueryKey,
  useGetCharacterLoyalty,
  getGetCharacterLoyaltyQueryKey,
  useGetCharacterStandings,
  getGetCharacterStandingsQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Plus, Trash2, AlertTriangle, ChevronDown, ChevronUp, Brain, Copy, Award, BarChart2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export function Characters() {
  const { data: characters, isLoading } = useListCharacters();
  const removeCharacter = useRemoveCharacter();
  const queryClient = useQueryClient();
  const [expanded, setExpanded] = useState<number | null>(null);

  const anyNeedsReauth = characters?.some((c) => c.needsReauth);

  const handleAddCharacter = () => {
    window.location.href = "/api/auth/eve/login";
  };

  const handleRemove = (id: number) => {
    if (confirm("Are you sure you want to remove this character?")) {
      removeCharacter.mutate(
        { characterId: id },
        {
          onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: getListCharactersQueryKey() });
          },
        }
      );
    }
  };

  const toggleExpand = (id: number) => {
    setExpanded((prev) => (prev === id ? null : id));
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <h2 className="text-2xl font-bold tracking-tight uppercase text-primary border-b border-border pb-2">
            Personnel Management
          </h2>
          <Skeleton className="h-10 w-32" />
        </div>
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center border-b border-border pb-2">
        <h2 className="text-2xl font-bold tracking-tight uppercase text-primary">
          Personnel Management
        </h2>
        <Button onClick={handleAddCharacter} className="gap-2">
          <Plus className="h-4 w-4" /> Add Character
        </Button>
      </div>

      {anyNeedsReauth && (
        <div className="flex items-start gap-3 p-4 rounded-lg border border-amber-500/40 bg-amber-500/5 text-amber-400">
          <AlertTriangle className="h-5 w-5 mt-0.5 shrink-0" />
          <div>
            <div className="font-semibold text-sm mb-1">Scope upgrade required</div>
            <div className="text-xs text-amber-400/80">
              One or more characters need to re-authenticate to access expanded data — implants,
              loyalty points, standings, and wallet journal. Use the "Re-authenticate" button on
              each character card below.
            </div>
          </div>
        </div>
      )}

      {!characters || characters.length === 0 ? (
        <div className="p-12 text-center text-muted-foreground border border-dashed border-border rounded-lg bg-card/50">
          No personnel authenticated. Please add a character to continue.
        </div>
      ) : (
        <div className="space-y-4">
          {characters.map((char) => (
            <Card key={char.characterId} className="bg-card border-border overflow-hidden">
              <CardContent className="p-0">
                <div className="flex items-start p-4 gap-4">
                  <img
                    src={
                      char.portraitUrl ||
                      `https://images.evetech.net/characters/${char.characterId}/portrait?size=128`
                    }
                    alt={char.characterName}
                    className="w-16 h-16 rounded-md border border-border bg-muted shrink-0"
                  />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-lg font-bold text-foreground">{char.characterName}</h3>
                      {char.needsReauth && (
                        <span className="flex items-center gap-1 text-xs font-mono bg-amber-500/10 text-amber-400 border border-amber-500/30 px-2 py-0.5 rounded">
                          <AlertTriangle className="h-3 w-3" /> Needs Re-auth
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground mt-1 space-y-0.5">
                      <div>Corp ID: {char.corporationId}</div>
                      {char.allianceId && <div>Alliance ID: {char.allianceId}</div>}
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-2 shrink-0">
                    <div className="text-xs font-mono font-bold text-primary bg-primary/10 px-2 py-1 rounded">
                      SEC {char.securityStatus?.toFixed(1) || "0.0"}
                    </div>
                    <div className="flex gap-2">
                      {char.needsReauth && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-8 gap-1 border-amber-500/40 text-amber-400 hover:bg-amber-500/10 text-xs"
                          onClick={() =>
                            (window.location.href = `/api/auth/eve/login?characterId=${char.characterId}`)
                          }
                        >
                          Re-authenticate
                        </Button>
                      )}
                      {!char.needsReauth && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-8 gap-1 text-xs"
                          onClick={() => toggleExpand(char.characterId)}
                        >
                          {expanded === char.characterId ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                          {expanded === char.characterId ? "Hide" : "Details"}
                        </Button>
                      )}
                    </div>
                  </div>
                </div>

                {expanded === char.characterId && (
                  <div className="border-t border-border">
                    <CharacterDetailPanel characterId={char.characterId} />
                  </div>
                )}

                <div className="bg-secondary/30 px-4 py-2 border-t border-border flex justify-between items-center">
                  <div className="text-xs font-mono text-muted-foreground">
                    ID: {char.characterId}
                  </div>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => handleRemove(char.characterId)}
                    disabled={removeCharacter.isPending}
                    className="h-7 gap-1 text-xs"
                  >
                    <Trash2 className="h-3 w-3" /> Remove
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

function CharacterDetailPanel({ characterId }: { characterId: number }) {
  const { data: implants, isLoading: loadingImplants } = useGetCharacterImplants(characterId, {
    query: { enabled: true, queryKey: getGetCharacterImplantsQueryKey(characterId) },
  });
  const { data: clones, isLoading: loadingClones } = useGetCharacterClones(characterId, {
    query: { enabled: true, queryKey: getGetCharacterClonesQueryKey(characterId) },
  });
  const { data: loyalty, isLoading: loadingLoyalty } = useGetCharacterLoyalty(characterId, {
    query: { enabled: true, queryKey: getGetCharacterLoyaltyQueryKey(characterId) },
  });
  const { data: standings, isLoading: loadingStandings } = useGetCharacterStandings(characterId, {
    query: { enabled: true, queryKey: getGetCharacterStandingsQueryKey(characterId) },
  });

  return (
    <Tabs defaultValue="implants" className="p-4">
      <TabsList className="bg-secondary/50 border border-border mb-4">
        <TabsTrigger
          value="implants"
          className="gap-1.5 data-[state=active]:bg-primary/20 data-[state=active]:text-primary text-xs"
        >
          <Brain className="h-3.5 w-3.5" /> Implants
        </TabsTrigger>
        <TabsTrigger
          value="clones"
          className="gap-1.5 data-[state=active]:bg-primary/20 data-[state=active]:text-primary text-xs"
        >
          <Copy className="h-3.5 w-3.5" /> Jump Clones
        </TabsTrigger>
        <TabsTrigger
          value="loyalty"
          className="gap-1.5 data-[state=active]:bg-primary/20 data-[state=active]:text-primary text-xs"
        >
          <Award className="h-3.5 w-3.5" /> Loyalty
        </TabsTrigger>
        <TabsTrigger
          value="standings"
          className="gap-1.5 data-[state=active]:bg-primary/20 data-[state=active]:text-primary text-xs"
        >
          <BarChart2 className="h-3.5 w-3.5" /> Standings
        </TabsTrigger>
      </TabsList>

      <TabsContent value="implants">
        {loadingImplants ? (
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-14 w-full" />
            ))}
          </div>
        ) : !implants || implants.length === 0 ? (
          <div className="text-center text-muted-foreground text-sm py-8">
            No implants fitted in active clone.
          </div>
        ) : (
          <div className="space-y-1.5">
            {implants.map((imp) => (
              <div
                key={imp.typeId}
                className="flex items-center gap-3 p-2.5 rounded bg-secondary/40 border border-border"
              >
                <div className="text-xs font-mono font-bold text-primary/70 bg-primary/10 px-1.5 py-0.5 rounded min-w-[44px] text-center shrink-0">
                  {imp.slot > 0 ? `SL ${imp.slot}` : "—"}
                </div>
                <img
                  src={`https://images.evetech.net/types/${imp.typeId}/icon?size=32`}
                  alt={imp.typeName}
                  className="w-7 h-7 rounded bg-muted shrink-0"
                  onError={(e) => {
                    (e.target as HTMLImageElement).style.display = "none";
                  }}
                />
                <div className="flex-1 min-w-0">
                  <div className="text-sm text-foreground truncate">{imp.typeName}</div>
                  {imp.bonus && (
                    <div className="text-xs text-emerald-400 font-mono truncate">{imp.bonus}</div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </TabsContent>

      <TabsContent value="clones">
        {loadingClones ? (
          <div className="space-y-2">
            {[1, 2].map((i) => (
              <Skeleton key={i} className="h-20 w-full" />
            ))}
          </div>
        ) : !clones || clones.jumpClones.length === 0 ? (
          <div className="text-center text-muted-foreground text-sm py-8">
            No jump clones installed.
          </div>
        ) : (
          <div className="space-y-3">
            {clones.lastCloneJumpDate && (
              <div className="text-xs text-muted-foreground">
                Last clone jump:{" "}
                {new Date(clones.lastCloneJumpDate).toLocaleString()}
              </div>
            )}
            {clones.jumpClones.map((jc) => (
              <div key={jc.jumpCloneId} className="rounded border border-border p-3 bg-secondary/30">
                <div className="text-xs font-mono text-muted-foreground mb-2">
                  {jc.name || `Clone #${jc.jumpCloneId}`} — Location{" "}
                  {jc.locationId}
                </div>
                {jc.implants.length === 0 ? (
                  <div className="text-xs text-muted-foreground italic">Empty clone</div>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {jc.implants.map((imp) => (
                      <span
                        key={imp.typeId}
                        className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded"
                      >
                        {imp.typeName}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </TabsContent>

      <TabsContent value="loyalty">
        {loadingLoyalty ? (
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-9 w-full" />
            ))}
          </div>
        ) : !loyalty || loyalty.length === 0 ? (
          <div className="text-center text-muted-foreground text-sm py-8">
            No loyalty points earned.
          </div>
        ) : (
          <div className="space-y-1">
            {loyalty.map((lp) => (
              <div
                key={lp.corporationId}
                className="flex items-center justify-between p-2 rounded bg-secondary/40 border border-border"
              >
                <div className="flex items-center gap-2">
                  <img
                    src={`https://images.evetech.net/corporations/${lp.corporationId}/logo?size=32`}
                    alt={lp.corporationName}
                    className="w-6 h-6 rounded bg-muted"
                    onError={(e) => {
                      (e.target as HTMLImageElement).style.display = "none";
                    }}
                  />
                  <span className="text-sm text-foreground">{lp.corporationName}</span>
                </div>
                <span className="text-sm font-mono font-bold text-primary">
                  {lp.loyaltyPoints.toLocaleString()} LP
                </span>
              </div>
            ))}
          </div>
        )}
      </TabsContent>

      <TabsContent value="standings">
        {loadingStandings ? (
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-9 w-full" />
            ))}
          </div>
        ) : !standings || standings.length === 0 ? (
          <div className="text-center text-muted-foreground text-sm py-8">
            No standings data.
          </div>
        ) : (
          <div className="space-y-1">
            {standings.map((s) => (
              <div
                key={s.fromId}
                className="flex items-center gap-3 p-2 rounded bg-secondary/40 border border-border"
              >
                <div className="flex-1 min-w-0">
                  <div className="text-sm text-foreground truncate">{s.fromName}</div>
                  <div className="text-xs text-muted-foreground capitalize">
                    {s.fromType.replace(/_/g, " ")}
                  </div>
                </div>
                <div
                  className={`text-sm font-mono font-bold shrink-0 ${
                    s.standing >= 5
                      ? "text-green-400"
                      : s.standing > 0
                      ? "text-emerald-500"
                      : s.standing === 0
                      ? "text-muted-foreground"
                      : s.standing > -5
                      ? "text-orange-400"
                      : "text-red-500"
                  }`}
                >
                  {s.standing > 0 ? "+" : ""}
                  {s.standing.toFixed(1)}
                </div>
                <div className="w-20 h-1.5 bg-secondary rounded-full overflow-hidden shrink-0">
                  <div
                    className={`h-full rounded-full ${s.standing >= 0 ? "bg-green-500" : "bg-red-500"}`}
                    style={{ width: `${Math.abs(s.standing) * 10}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </TabsContent>
    </Tabs>
  );
}
