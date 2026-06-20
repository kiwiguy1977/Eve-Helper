import React, { useState, useEffect, useRef } from "react";
import { useGetSettings, useUpdateSettings, useUniverseSearch } from "@workspace/api-client-react";
import type { UserSettings, PreferredStation } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Settings2, MapPin, Building2, TrendingUp, Check, Loader2, X } from "lucide-react";

const BUILD_CATEGORIES: { key: string; label: string }[] = [
  { key: "t1_ships", label: "T1 Ships" },
  { key: "t2_ships", label: "T2 Ships" },
  { key: "t3_ships", label: "T3 Ships" },
  { key: "t1_modules", label: "T1 Modules" },
  { key: "t2_modules", label: "T2 Modules" },
  { key: "structures", label: "Structures" },
  { key: "reactions", label: "Reactions" },
];

interface SearchResult {
  id: number;
  name: string;
  category: string;
}

function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

function LocationPicker({
  label,
  value,
  valueName,
  category,
  onSelect,
  onClear,
  placeholder,
}: {
  label: string;
  value: number | null;
  valueName: string | null;
  category: string;
  onSelect: (result: SearchResult) => void;
  onClear: () => void;
  placeholder?: string;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const debouncedQ = useDebounce(query, 350);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const { data: results = [], isFetching } = useUniverseSearch(
    { q: debouncedQ, category },
    {
      query: {
        queryKey: ["universeSearch", debouncedQ, category] as const,
        enabled: debouncedQ.length >= 3,
        staleTime: 60_000,
      },
    }
  );

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  return (
    <div className="space-y-1.5">
      <label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{label}</label>
      {value ? (
        <div className="flex items-center gap-2 p-2.5 rounded bg-secondary/50 border border-border">
          <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
          <span className="text-sm text-foreground flex-1 truncate">{valueName ?? `ID ${value}`}</span>
          <button onClick={onClear} className="text-muted-foreground hover:text-destructive transition-colors">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <div className="relative" ref={dropdownRef}>
          <Input
            value={query}
            onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
            onFocus={() => query.length >= 3 && setOpen(true)}
            placeholder={placeholder ?? "Type to search…"}
            className="bg-secondary/40 border-border text-sm"
          />
          {isFetching && (
            <Loader2 className="absolute right-2.5 top-2.5 h-4 w-4 animate-spin text-muted-foreground" />
          )}
          {open && results.length > 0 && (
            <div className="absolute z-50 top-full mt-1 left-0 right-0 bg-popover border border-border rounded-md shadow-lg max-h-56 overflow-y-auto">
              {(results as SearchResult[]).map((r) => (
                <button
                  key={r.id}
                  className="w-full text-left px-3 py-2 text-sm hover:bg-secondary/60 transition-colors truncate"
                  onClick={() => {
                    onSelect(r);
                    setQuery("");
                    setOpen(false);
                  }}
                >
                  <span className="text-foreground">{r.name}</span>
                  <span className="text-muted-foreground text-xs ml-2">
                    {r.category === "solar_system" ? "System" : "Station"}
                  </span>
                </button>
              ))}
            </div>
          )}
          {open && debouncedQ.length >= 3 && !isFetching && results.length === 0 && (
            <div className="absolute z-50 top-full mt-1 left-0 right-0 bg-popover border border-border rounded-md shadow-lg px-3 py-2 text-sm text-muted-foreground">
              No results for "{debouncedQ}"
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function Settings() {
  const { data: settingsData, isLoading } = useGetSettings();
  const updateSettings = useUpdateSettings();
  const { toast } = useToast();

  const [draft, setDraft] = useState<UserSettings | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (settingsData && !draft) {
      setDraft(settingsData);
    }
  }, [settingsData, draft]);

  function updateDraft(patch: Partial<UserSettings>) {
    setDraft((prev) => (prev ? { ...prev, ...patch } : null));
  }

  function setStation(catKey: string, result: SearchResult | null) {
    if (!draft) return;
    const filtered = draft.preferredStations.filter((s) => s.category !== catKey);
    if (result) {
      filtered.push({ category: catKey, locationId: result.id, locationName: result.name });
    }
    updateDraft({ preferredStations: filtered });
  }

  async function handleSave() {
    if (!draft) return;
    setSaving(true);
    try {
      await updateSettings.mutateAsync({ data: draft });
      toast({ title: "Settings saved", description: "Your preferences have been updated." });
    } catch {
      toast({ title: "Save failed", description: "Could not save settings. Please try again.", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  }

  if (isLoading || !draft) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground tracking-tight">Settings</h1>
          <p className="text-muted-foreground text-sm mt-1">Configure your EVE Companion preferences</p>
        </div>
        <div className="space-y-4">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-36 w-full" />)}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-foreground tracking-tight flex items-center gap-2">
            <Settings2 className="h-6 w-6 text-primary" />
            Settings
          </h1>
          <p className="text-muted-foreground text-sm mt-1">Configure your EVE Companion preferences</p>
        </div>
        <Button onClick={handleSave} disabled={saving} className="gap-2">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          Save Changes
        </Button>
      </div>

      {/* Home System */}
      <Card className="border-border">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium flex items-center gap-2 text-foreground">
            <MapPin className="h-4 w-4 text-primary" />
            Home System
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Used for distance and route calculations in the Production Planner and Mining sections.
          </p>
        </CardHeader>
        <CardContent>
          <LocationPicker
            label="Home System"
            value={draft.homeSystemId}
            valueName={draft.homeSystemName}
            category="solar_system"
            placeholder="Search for a solar system…"
            onSelect={(r) => updateDraft({ homeSystemId: r.id, homeSystemName: r.name })}
            onClear={() => updateDraft({ homeSystemId: null, homeSystemName: null })}
          />
        </CardContent>
      </Card>

      {/* Trade Hub */}
      <Card className="border-border">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium flex items-center gap-2 text-foreground">
            <TrendingUp className="h-4 w-4 text-primary" />
            Default Trade Hub
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Market prices and shopping lists in the Planner will use this station for buy/sell estimates.
            Defaults to Jita 4-4.
          </p>
        </CardHeader>
        <CardContent>
          <LocationPicker
            label="Trade Hub Station"
            value={draft.tradeHubId}
            valueName={draft.tradeHubName}
            category="station,structure"
            placeholder="Search for a station or structure…"
            onSelect={(r) => updateDraft({ tradeHubId: r.id, tradeHubName: r.name })}
            onClear={() => updateDraft({ tradeHubId: null, tradeHubName: null })}
          />
        </CardContent>
      </Card>

      {/* Preferred Manufacturing Stations */}
      <Card className="border-border">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium flex items-center gap-2 text-foreground">
            <Building2 className="h-4 w-4 text-primary" />
            Preferred Manufacturing Stations
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Set your preferred build location per item category. Used by the Production Planner to suggest industry slots.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          {BUILD_CATEGORIES.map(({ key, label }) => {
            const existing = draft.preferredStations.find((s) => s.category === key) ?? null;
            return (
              <LocationPicker
                key={key}
                label={label}
                value={existing?.locationId ?? null}
                valueName={existing?.locationName ?? null}
                category="station,structure"
                placeholder={`Search for a station or structure (${label})…`}
                onSelect={(r) => setStation(key, r)}
                onClear={() => setStation(key, null)}
              />
            );
          })}
        </CardContent>
      </Card>

      <div className="flex justify-end pb-8">
        <Button onClick={handleSave} disabled={saving} className="gap-2 w-32">
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          Save Changes
        </Button>
      </div>
    </div>
  );
}
