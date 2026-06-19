import { useState } from "react";
import { useGetMe, useGetCharacterAssets } from "@workspace/api-client-react";
import { useListCharacters } from "@workspace/api-client-react";
import { Package, ChevronDown, ChevronRight, MapPin, Building2, Globe, Search } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";

function LocationIcon({ type }: { type: string }) {
  if (type === "structure") return <Building2 className="h-4 w-4 text-amber-400" />;
  if (type === "solar_system") return <Globe className="h-4 w-4 text-blue-400" />;
  return <MapPin className="h-4 w-4 text-primary" />;
}

function LocationCard({
  location,
  search,
}: {
  location: {
    locationId: number;
    locationName: string;
    locationType: string;
    itemCount: number;
    totalItems: number;
    items: { itemId: number; typeId: number; typeName: string; quantity: number; locationFlag: string; isSingleton: boolean }[];
  };
  search: string;
}) {
  const [open, setOpen] = useState(false);

  const filtered = search
    ? location.items.filter((i) =>
        i.typeName.toLowerCase().includes(search.toLowerCase())
      )
    : location.items;

  if (search && filtered.length === 0) return null;

  return (
    <div className="border border-border rounded-lg overflow-hidden bg-card">
      <button
        className="w-full flex items-center gap-3 px-4 py-3 hover:bg-secondary/50 transition-colors text-left"
        onClick={() => setOpen((o) => !o)}
      >
        <LocationIcon type={location.locationType} />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-foreground truncate font-mono">
            {location.locationName}
          </p>
          <p className="text-xs text-muted-foreground">
            {location.itemCount.toLocaleString()} unique items &middot; {location.totalItems.toLocaleString()} total
          </p>
        </div>
        {open ? (
          <ChevronDown className="h-4 w-4 text-muted-foreground shrink-0" />
        ) : (
          <ChevronRight className="h-4 w-4 text-muted-foreground shrink-0" />
        )}
      </button>

      {(open || search) && filtered.length > 0 && (
        <div className="border-t border-border divide-y divide-border/50 max-h-96 overflow-y-auto">
          {filtered.map((item) => (
            <div key={item.itemId} className="flex items-center gap-3 px-4 py-2 hover:bg-secondary/30 text-sm">
              <img
                src={`https://images.evetech.net/types/${item.typeId}/icon?size=32`}
                alt={item.typeName}
                className="w-7 h-7 rounded border border-border/50 bg-background shrink-0"
                onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
              />
              <span className="flex-1 text-foreground truncate">{item.typeName}</span>
              <span className="text-xs text-muted-foreground font-mono shrink-0 ml-2">
                {item.locationFlag !== "Hangar" ? (
                  <span className="text-amber-400/80 mr-2">{item.locationFlag}</span>
                ) : null}
                {item.isSingleton ? (
                  <span className="text-primary/80">fitted</span>
                ) : (
                  <span className="text-emerald-400">×{item.quantity.toLocaleString()}</span>
                )}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function CharacterAssets({
  characterId,
  search,
}: {
  characterId: number;
  search: string;
}) {
  const { data, isLoading, error } = useGetCharacterAssets(characterId);

  if (isLoading) {
    return (
      <div className="space-y-2">
        {[1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-16 w-full" />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 text-center text-sm text-muted-foreground border border-dashed border-border rounded-lg">
        Failed to load assets. Re-authenticate the character to grant inventory access.
      </div>
    );
  }

  if (!data || data.length === 0) {
    return (
      <div className="p-8 text-center text-muted-foreground border border-dashed border-border rounded-lg">
        No assets found for this character.
      </div>
    );
  }

  const totalItems = data.reduce((s, l) => s + l.totalItems, 0);
  const totalLocations = data.length;

  return (
    <div className="space-y-3">
      <div className="flex gap-4 text-xs font-mono text-muted-foreground mb-4">
        <span><span className="text-primary">{totalLocations}</span> locations</span>
        <span><span className="text-primary">{totalItems.toLocaleString()}</span> total items</span>
      </div>
      {data.map((loc) => (
        <LocationCard key={loc.locationId} location={loc} search={search} />
      ))}
    </div>
  );
}

export function Assets() {
  const { data: me } = useGetMe();
  const { data: characters, isLoading: charsLoading } = useListCharacters();
  const [selectedCharId, setSelectedCharId] = useState<number | null>(null);
  const [search, setSearch] = useState("");

  const activeCharId =
    selectedCharId ??
    (characters && characters.length > 0 ? characters[0]!.characterId : null) ??
    me?.primaryCharacterId ??
    null;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight uppercase text-primary border-b border-border pb-2 inline-block">
          Inventory
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          Personal assets across all stations and structures
        </p>
      </div>

      {/* Controls */}
      <div className="flex flex-col sm:flex-row gap-3">
        {/* Character selector */}
        <div className="flex gap-2 flex-wrap">
          {charsLoading ? (
            <Skeleton className="h-9 w-32" />
          ) : (
            characters?.map((c) => (
              <button
                key={c.characterId}
                onClick={() => setSelectedCharId(c.characterId)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-md border text-sm font-medium transition-colors ${
                  activeCharId === c.characterId
                    ? "bg-primary/10 border-primary/40 text-primary"
                    : "border-border text-muted-foreground hover:text-foreground hover:border-border/80 bg-card"
                }`}
              >
                <img
                  src={`https://images.evetech.net/characters/${c.characterId}/portrait?size=32`}
                  alt={c.characterName}
                  className="w-5 h-5 rounded-full"
                />
                {c.characterName}
              </button>
            ))
          )}
        </div>

        {/* Search */}
        <div className="relative sm:ml-auto sm:w-64">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
          <Input
            placeholder="Search items..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 font-mono text-sm bg-card border-border"
          />
        </div>
      </div>

      {/* Assets list */}
      {activeCharId ? (
        <CharacterAssets characterId={activeCharId} search={search} />
      ) : (
        <div className="flex items-center justify-center py-16 text-muted-foreground">
          <div className="flex flex-col items-center gap-3">
            <Package className="h-12 w-12 opacity-20" />
            <p className="text-sm">No characters authenticated</p>
          </div>
        </div>
      )}
    </div>
  );
}
