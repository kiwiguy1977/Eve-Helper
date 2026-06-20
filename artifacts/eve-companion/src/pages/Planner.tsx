import { useState } from "react";
import { Link, useLocation } from "wouter";
import { useListProjects, useCreateProject, useDeleteProject, useSearchBlueprints, useGetSettings, getSearchBlueprintsQueryKey } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, ClipboardList, Search, Loader2, MapPin, TrendingUp, Settings } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useDebounce } from "@/hooks/use-debounce";

export function Planner() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { data: projects = [], isLoading } = useListProjects();
  const { data: settings } = useGetSettings();
  const deleteProject = useDeleteProject();
  const createProject = useCreateProject();

  const [showCreate, setShowCreate] = useState(false);
  const [projectName, setProjectName] = useState("");
  const [runs, setRuns] = useState("1");
  const [me, setMe] = useState("10");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState<{ typeId: number; typeName: string } | null>(null);

  const debouncedSearch = useDebounce(searchQuery, 400);
  const { data: searchResults = [], isFetching: isSearching } = useSearchBlueprints(
    { q: debouncedSearch },
    { query: { enabled: debouncedSearch.length >= 2, queryKey: getSearchBlueprintsQueryKey({ q: debouncedSearch }) } }
  );

  const handleCreate = () => {
    if (!selectedType || !projectName.trim()) return;
    createProject.mutate(
      {
        data: {
          name: projectName.trim(),
          productTypeId: selectedType.typeId,
          runs: Math.max(1, parseInt(runs) || 1),
          me: Math.min(10, Math.max(0, parseInt(me) || 10)),
        },
      },
      {
        onSuccess: (project) => {
          queryClient.invalidateQueries({ queryKey: ["listProjects"] });
          setShowCreate(false);
          resetForm();
          setLocation(`/planner/${project.id}`);
        },
        onError: () => toast({ title: "Failed to create project", variant: "destructive" }),
      }
    );
  };

  const handleDelete = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    deleteProject.mutate(
      { id },
      {
        onSuccess: () => queryClient.invalidateQueries({ queryKey: ["listProjects"] }),
        onError: () => toast({ title: "Failed to delete project", variant: "destructive" }),
      }
    );
  };

  const resetForm = () => {
    setProjectName("");
    setRuns("1");
    setMe("10");
    setSearchQuery("");
    setSelectedType(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-wider text-primary">PRODUCTION PLANNER</h1>
          <p className="text-sm text-muted-foreground mt-1">Blueprint bill-of-materials planning across characters</p>
        </div>
        <Button onClick={() => setShowCreate(true)} className="gap-2">
          <Plus className="h-4 w-4" />
          New Project
        </Button>
      </div>

      {/* Settings context bar */}
      <div className="flex items-center gap-4 px-3 py-2 rounded-md bg-muted/30 border border-border text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <MapPin className="h-3.5 w-3.5 text-primary/70" />
          <span className="text-foreground/70">Home:</span>
          <span className={settings?.homeSystemName ? "text-foreground" : "text-muted-foreground/50 italic"}>
            {settings?.homeSystemName ?? "Not set"}
          </span>
        </span>
        <span className="text-border">|</span>
        <span className="flex items-center gap-1.5">
          <TrendingUp className="h-3.5 w-3.5 text-primary/70" />
          <span className="text-foreground/70">Market:</span>
          <span className={settings?.tradeHubName ? "text-foreground" : "text-muted-foreground/50 italic"}>
            {settings?.tradeHubName ?? "Not set"}
          </span>
        </span>
        {(!settings?.homeSystemId || !settings?.tradeHubId) && (
          <>
            <span className="text-border">|</span>
            <Link href="/settings">
              <span className="flex items-center gap-1 text-primary hover:text-primary/80 transition-colors cursor-pointer">
                <Settings className="h-3 w-3" />
                Configure in Settings →
              </span>
            </Link>
          </>
        )}
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </div>
      ) : projects.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground gap-4">
          <ClipboardList className="h-12 w-12 opacity-30" />
          <p className="text-sm">No projects yet. Create one to start planning a production run.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {projects.map((p) => (
            <Card
              key={p.id}
              className="cursor-pointer hover:border-primary/50 transition-colors bg-card"
              onClick={() => setLocation(`/planner/${p.id}`)}
            >
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-foreground truncate">{p.name}</p>
                    <p className="text-xs text-muted-foreground mt-0.5 truncate">{p.productName}</p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 text-muted-foreground hover:text-destructive shrink-0"
                    onClick={(e) => handleDelete(p.id, e)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
                <div className="flex items-center gap-2 mt-3">
                  <Badge variant="outline" className="text-xs">
                    {p.runs.toLocaleString()} runs
                  </Badge>
                  <Badge variant="outline" className="text-xs">
                    ME {p.me}
                  </Badge>
                  <span className="text-xs text-muted-foreground ml-auto">
                    {new Date(p.updatedAt).toLocaleDateString()}
                  </span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={showCreate} onOpenChange={(open) => { setShowCreate(open); if (!open) resetForm(); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>New Production Project</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label>Project Name</Label>
              <Input
                placeholder="e.g. Megathron batch Q3"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Item to Manufacture</Label>
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  className="pl-8"
                  placeholder="Search for item…"
                  value={searchQuery}
                  onChange={(e) => { setSearchQuery(e.target.value); setSelectedType(null); }}
                />
              </div>
              {selectedType && (
                <p className="text-xs text-primary">✓ {selectedType.typeName}</p>
              )}
              {isSearching && (
                <p className="text-xs text-muted-foreground">Searching…</p>
              )}
              {!selectedType && searchResults.length > 0 && (
                <div className="border border-border rounded-md overflow-auto max-h-40 bg-popover">
                  {searchResults.map((r) => (
                    <button
                      key={r.typeId}
                      className="w-full text-left px-3 py-2 text-sm hover:bg-secondary transition-colors"
                      onClick={() => { setSelectedType(r); setSearchQuery(r.typeName); }}
                    >
                      {r.typeName}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label>Runs</Label>
                <Input
                  type="number"
                  min={1}
                  value={runs}
                  onChange={(e) => setRuns(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Material Efficiency (ME)</Label>
                <Input
                  type="number"
                  min={0}
                  max={10}
                  value={me}
                  onChange={(e) => setMe(e.target.value)}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setShowCreate(false); resetForm(); }}>
              Cancel
            </Button>
            <Button
              disabled={!selectedType || !projectName.trim() || createProject.isPending}
              onClick={handleCreate}
            >
              {createProject.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
              Create Project
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
