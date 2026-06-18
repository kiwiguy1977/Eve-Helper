import React from "react";
import { useListCharacters, useRemoveCharacter, getListCharactersQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Plus, Trash2 } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { formatIsk } from "@/lib/formatters";

export function Characters() {
  const { data: characters, isLoading } = useListCharacters();
  const removeCharacter = useRemoveCharacter();
  const queryClient = useQueryClient();

  const handleAddCharacter = () => {
    window.location.href = "/api/auth/eve/login";
  };

  const handleRemove = (id: number) => {
    if (confirm("Are you sure you want to remove this character?")) {
      removeCharacter.mutate({ characterId: id }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListCharactersQueryKey() });
        }
      });
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="flex justify-between items-center">
          <h2 className="text-2xl font-bold tracking-tight uppercase text-primary border-b border-border pb-2">Personnel Management</h2>
          <Skeleton className="h-10 w-32" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map(i => <Skeleton key={i} className="h-32 w-full" />)}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center border-b border-border pb-2">
        <h2 className="text-2xl font-bold tracking-tight uppercase text-primary">Personnel Management</h2>
        <Button onClick={handleAddCharacter} className="gap-2">
          <Plus className="h-4 w-4" /> Add Character
        </Button>
      </div>

      {!characters || characters.length === 0 ? (
        <div className="p-12 text-center text-muted-foreground border border-dashed border-border rounded-lg bg-card/50">
          No personnel authenticated. Please add a character to continue.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {characters.map((char) => (
            <Card key={char.characterId} className="bg-card border-border overflow-hidden relative group">
              <CardContent className="p-0">
                <div className="flex items-start p-4 gap-4">
                  <img 
                    src={char.portraitUrl || `https://images.evetech.net/characters/${char.characterId}/portrait?size=128`} 
                    alt={char.characterName}
                    className="w-16 h-16 rounded-md border border-border bg-muted"
                  />
                  <div className="flex-1 min-w-0">
                    <h3 className="text-lg font-bold text-foreground truncate">{char.characterName}</h3>
                    <div className="text-xs text-muted-foreground mt-1 space-y-1">
                      <div>Corp: {char.corporationId}</div>
                      {char.allianceId && <div>Alliance: {char.allianceId}</div>}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-mono font-bold text-primary bg-primary/10 px-2 py-1 rounded inline-block">
                      SEC {char.securityStatus?.toFixed(1) || "0.0"}
                    </div>
                  </div>
                </div>
                
                <div className="bg-secondary/50 p-3 border-t border-border flex justify-between items-center">
                  <div className="text-xs font-mono text-muted-foreground">ID: {char.characterId}</div>
                  <Button 
                    variant="destructive" 
                    size="sm" 
                    onClick={() => handleRemove(char.characterId)}
                    disabled={removeCharacter.isPending}
                    className="h-8 gap-1 opacity-0 group-hover:opacity-100 transition-opacity"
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
