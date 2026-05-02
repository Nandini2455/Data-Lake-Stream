import { useState, useEffect, useCallback } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { TreeView } from "@/components/TreeView";
import { DetailsPanel } from "@/components/DetailsPanel";
import {
  TreeNode,
  MetadataLog,
  RawNode,
  buildDataLakeTree,
  resolveMetadata,
  countTables,
  TableMetadata,
} from "@/lib/dataAdapter";
import { Database, Layers, RefreshCw, Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";

const queryClient = new QueryClient();

// Layer configuration — add more layers here without changing UI logic.
// Each layer maps a label to a public JSON file path.
// If a layer's JSON file is missing or fails to load, it will appear in the tree
// as an "unavailable" node rather than breaking the entire app.
const LAYER_CONFIG: { name: string; label: string; jsonPath: string }[] = [
  { name: "bronze", label: "Bronze", jsonPath: "/database_log.json" },
  { name: "silver", label: "Silver", jsonPath: "/silver_database_log.json" },
  // { name: "gold", label: "Gold", jsonPath: "/gold_database_log.json" },
];

function useTheme() {
  const [dark, setDark] = useState(() => {
    if (typeof window === "undefined") return false;
    return localStorage.getItem("theme") === "dark" ||
      (!localStorage.getItem("theme") && window.matchMedia("(prefers-color-scheme: dark)").matches);
  });

  useEffect(() => {
    if (dark) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
    }
  }, [dark]);

  return { dark, toggle: () => setDark((d) => !d) };
}

function AppShell() {
  const { dark, toggle } = useTheme();

  const [tree, setTree] = useState<TreeNode | null>(null);
  const [metadata, setMetadata] = useState<MetadataLog>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedNode, setSelectedNode] = useState<TreeNode | null>(null);
  const [selectedMetadata, setSelectedMetadata] = useState<TableMetadata | null>(null);
  const availableLayers = LAYER_CONFIG.length;

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Load metadata log
      const metaRes = await fetch("/metadata_log.json");
      if (!metaRes.ok) throw new Error("Failed to load metadata_log.json");
      const metaData: MetadataLog = await metaRes.json();
      setMetadata(metaData);

      // Load each layer's database log independently — a missing/failed layer
      // becomes an unavailable-layer node instead of crashing the whole load.
      const layerResults = await Promise.all(
        LAYER_CONFIG.map(async (layer) => {
          try {
            const res = await fetch(layer.jsonPath);
            if (!res.ok) return { name: layer.name, label: layer.label, databaseLog: null };
            const data: RawNode = await res.json();
            return { name: layer.name, label: layer.label, databaseLog: data };
          } catch {
            return { name: layer.name, label: layer.label, databaseLog: null };
          }
        })
      );

      const builtTree = buildDataLakeTree(layerResults);
      setTree(builtTree);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unknown error loading data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSelectNode = useCallback(
    (node: TreeNode) => {
      setSelectedNode(node);
      // Only resolve metadata for actual tables; other node types show their own panel state
      setSelectedMetadata(node.type === "table" ? resolveMetadata(metadata, node.path) : null);
    },
    [metadata]
  );

  const totalTables = tree ? countTables(tree) : 0;

  return (
    <div className="flex flex-col h-screen bg-background text-foreground">
      {/* Top Header */}
      <header
        data-testid="header"
        className="flex items-center justify-between px-4 py-2.5 border-b border-border bg-card shrink-0 shadow-xs"
      >
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-primary/15 flex items-center justify-center">
            <Database size={15} className="text-primary" />
          </div>
          <div>
            <h1 className="text-sm font-semibold text-foreground leading-tight">
              Data Lake Schema Explorer
            </h1>
            <p className="text-[10px] text-muted-foreground leading-tight">
              Browse and inspect your data lake structure
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {!loading && tree && (
            <div className="hidden sm:flex items-center gap-3 text-xs text-muted-foreground mr-2">
              <div className="flex items-center gap-1.5">
                <Layers size={11} />
                <span>{availableLayers} layer{availableLayers !== 1 ? "s" : ""}</span>
              </div>
              <div className="w-px h-3 bg-border" />
              <div className="flex items-center gap-1.5">
                <Database size={11} />
                <span data-testid="text-table-count">{totalTables.toLocaleString()} tables</span>
              </div>
            </div>
          )}

          <Button
            data-testid="button-refresh"
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={loadData}
            disabled={loading}
            title="Refresh data"
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
          </Button>

          <Button
            data-testid="button-toggle-theme"
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            onClick={toggle}
            title={dark ? "Switch to light mode" : "Switch to dark mode"}
          >
            {dark ? <Sun size={13} /> : <Moon size={13} />}
          </Button>
        </div>
      </header>

      {/* Main content */}
      <main className="flex flex-1 overflow-hidden">
        {/* Left panel — Tree */}
        <aside
          data-testid="panel-tree"
          className="w-72 shrink-0 bg-sidebar border-r border-sidebar-border flex flex-col overflow-hidden"
        >
          {loading ? (
            <div className="flex flex-col items-center justify-center h-full gap-3 text-center px-6">
              <RefreshCw size={20} className="animate-spin text-sidebar-primary" />
              <p className="text-xs text-sidebar-foreground/60">Loading schema data...</p>
            </div>
          ) : error ? (
            <div className="p-4 text-xs text-destructive bg-destructive/10 m-3 rounded-lg border border-destructive/20">
              <p className="font-semibold mb-1">Failed to load data</p>
              <p className="opacity-80">{error}</p>
            </div>
          ) : tree ? (
            <TreeView
              root={tree}
              selectedId={selectedNode?.id ?? null}
              onSelectNode={handleSelectNode}
            />
          ) : null}
        </aside>

        {/* Right panel — Details */}
        <section
          data-testid="panel-details"
          className="flex-1 overflow-hidden flex flex-col bg-background"
        >
          <DetailsPanel
            selectedNode={selectedNode}
            metadata={selectedMetadata}
          />
        </section>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AppShell />
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}
