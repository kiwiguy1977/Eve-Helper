import React from "react";
import { useListCharacters } from "@workspace/api-client-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";

interface CharacterSelectorProps {
  selectedId: number | null;
  onSelect: (id: number) => void;
}

export function CharacterSelector({ selectedId, onSelect }: CharacterSelectorProps) {
  const { data: characters, isLoading } = useListCharacters();

  React.useEffect(() => {
    if (characters && characters.length > 0 && !selectedId) {
      onSelect(characters[0].characterId);
    }
  }, [characters, selectedId, onSelect]);

  if (isLoading) {
    return <Skeleton className="h-10 w-[200px]" />;
  }

  if (!characters || characters.length === 0) {
    return (
      <div className="h-10 px-3 flex items-center border border-destructive/50 rounded-md text-destructive text-sm bg-destructive/10">
        No characters available
      </div>
    );
  }

  return (
    <Select value={selectedId?.toString() || ""} onValueChange={(val) => onSelect(parseInt(val, 10))}>
      <SelectTrigger className="w-[250px] bg-card border-border">
        <SelectValue placeholder="Select Character" />
      </SelectTrigger>
      <SelectContent>
        {characters.map((char) => (
          <SelectItem key={char.characterId} value={char.characterId.toString()}>
            <div className="flex items-center gap-2">
              <img 
                src={char.portraitUrl || `https://images.evetech.net/characters/${char.characterId}/portrait?size=32`} 
                alt={char.characterName} 
                className="w-6 h-6 rounded-full"
              />
              <span>{char.characterName}</span>
            </div>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
