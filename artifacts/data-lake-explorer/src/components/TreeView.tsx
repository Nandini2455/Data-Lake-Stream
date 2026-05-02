import { useState, useCallback } from "react";
import { ChevronRight, ChevronDown, Database, Table2, Layers, FolderOpen, Folder, HardDrive, Search, X, CloudOff } from "lucide-react";
import { TreeNode, NodeType, filterTree } from "@/lib/dataAdapter";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

interface TreeViewProps {
  root: TreeNode;
  selectedId: string | null;
  onSelectNode: (node: TreeNode) => void;
}

const LAYER_COLORS: Record<string, string> = {
  bronze: "text-amber-500 dark:text-amber-400",
  silver: "text-slate-400 dark:text-slate-300",
  gold: "text-yellow-500 dark:text-yellow-400",
};

const LAYER_BADGES: Record<string, string> = {
  bronze: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300 border-amber-200 dark:border-amber-800",
  silver: "bg-slate-100 text-slate-700 dark:bg-slate-800/60 dark:text-slate-300 border-slate-200 dark:border-slate-700",
  gold: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300 border-yellow-200 dark:border-yellow-800",
};

function getNodeIcon(type: NodeType, name: string, expanded: boolean) {
  const cls = "shrink-0";
  switch (type) {
    case "root":
      return <HardDrive size={15} className={`${cls} text-primary`} />;
    case "layer": {
      const key = name.toLowerCase();
      const color = LAYER_COLORS[key] ?? "text-primary";
      return <Layers size={14} className={`${cls} ${color}`} />;
    }
    case "unavailable-layer": {
      const key = name.toLowerCase();
      const color = LAYER_COLORS[key] ?? "text-sidebar-foreground/40";
      return <Layers size={14} className={`${cls} ${color} opacity-50`} />;
    }
    case "main-database":
    case "sub-database":
      return <Database size={13} className={`${cls} text-blue-500 dark:text-blue-400`} />;
    case "schema":
      return expanded
        ? <FolderOpen size={13} className={`${cls} text-violet-500 dark:text-violet-400`} />
        : <Folder size={13} className={`${cls} text-violet-500 dark:text-violet-400`} />;
    case "table":
      return <Table2 size={13} className={`${cls} text-teal-500 dark:text-teal-400`} />;
    default:
      return <Folder size={13} className={cls} />;
  }
}

function getIndentPadding(depth: number): string {
  return `${depth * 14}px`;
}

interface TreeNodeRowProps {
  node: TreeNode;
  depth: number;
  selectedId: string | null;
  expandedIds: Set<string>;
  onToggle: (id: string) => void;
  onSelectNode: (node: TreeNode) => void;
}

function TreeNodeRow({ node, depth, selectedId, expandedIds, onToggle, onSelectNode }: TreeNodeRowProps) {
  const isExpanded = expandedIds.has(node.id);
  const isSelected = node.id === selectedId;
  const hasChildren = node.children && node.children.length > 0;
  const isTable = node.type === "table";
  const isUnavailableLayer = node.type === "unavailable-layer";

  const handleClick = () => {
    if (isTable || isUnavailableLayer) {
      onSelectNode(node);
    } else if (hasChildren) {
      onToggle(node.id);
    }
  };

  const layerKey = (node.type === "layer" || node.type === "unavailable-layer")
    ? node.name.toLowerCase()
    : "";
  const layerBadgeClass = LAYER_BADGES[layerKey] ?? "";

  return (
    <>
      <div
        data-testid={`tree-node-${node.id}`}
        onClick={handleClick}
        className={`
          group flex items-center gap-1.5 py-1 pr-3 rounded-md cursor-pointer select-none transition-colors duration-100
          ${isSelected
            ? "bg-primary/15 text-primary font-medium"
            : isUnavailableLayer
              ? "hover:bg-sidebar-accent/30 text-sidebar-foreground/50"
              : isTable
                ? "hover:bg-sidebar-accent/60 text-sidebar-foreground/90"
                : "hover:bg-sidebar-accent/40 text-sidebar-foreground"
          }
        `}
        style={{ paddingLeft: `calc(${getIndentPadding(depth)} + 6px)` }}
        role={isTable || isUnavailableLayer ? "button" : "treeitem"}
        aria-expanded={hasChildren ? isExpanded : undefined}
        aria-selected={isSelected}
      >
        {/* Expand/collapse chevron */}
        <span className="w-4 shrink-0 flex items-center justify-center">
          {hasChildren ? (
            isExpanded
              ? <ChevronDown size={13} className="text-sidebar-foreground/50 group-hover:text-sidebar-foreground/80 transition-colors" />
              : <ChevronRight size={13} className="text-sidebar-foreground/50 group-hover:text-sidebar-foreground/80 transition-colors" />
          ) : null}
        </span>

        {getNodeIcon(node.type, node.name, isExpanded)}

        <span className={`truncate text-xs leading-5 flex-1 min-w-0 ${isUnavailableLayer ? "italic opacity-60" : ""}`}>
          {node.name}
        </span>

        {(node.type === "layer" || node.type === "unavailable-layer") && layerBadgeClass && (
          <span className={`text-[9px] uppercase font-semibold px-1.5 py-0.5 rounded border ${layerBadgeClass} shrink-0 ${isUnavailableLayer ? "opacity-50" : ""}`}>
            {node.name}
          </span>
        )}

        {node.type === "unavailable-layer" && (
          <CloudOff size={11} className="shrink-0 text-sidebar-foreground/30 ml-0.5" />
        )}

        {node.type === "schema" && hasChildren && (
          <span className="text-[9px] text-sidebar-foreground/40 font-mono shrink-0">
            {node.children!.length}
          </span>
        )}
      </div>

      {/* Children (animated expand) */}
      {hasChildren && isExpanded && (
        <div className="transition-all">
          {node.children!.map((child) => (
            <TreeNodeRow
              key={child.id}
              node={child}
              depth={depth + 1}
              selectedId={selectedId}
              expandedIds={expandedIds}
              onToggle={onToggle}
              onSelectNode={onSelectNode}
            />
          ))}
        </div>
      )}
    </>
  );
}

export function TreeView({ root, selectedId, onSelectNode }: TreeViewProps) {
  const [search, setSearch] = useState("");
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => {
    // Default: expand root and all layers
    const ids = new Set<string>();
    ids.add(root.id);
    root.children?.forEach((layer) => ids.add(layer.id));
    return ids;
  });

  const handleToggle = useCallback((id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  // When searching, auto-expand all matching nodes
  const displayRoot = search ? filterTree(root, search) : root;

  // If search is active, expand everything in filtered tree
  const searchExpandedIds = useCallback((node: TreeNode | null, ids: Set<string>) => {
    if (!node) return;
    if (node.children?.length) {
      ids.add(node.id);
      node.children.forEach((c) => searchExpandedIds(c, ids));
    }
  }, []);

  let effectiveExpandedIds = expandedIds;
  if (search && displayRoot) {
    const allIds = new Set<string>();
    searchExpandedIds(displayRoot, allIds);
    effectiveExpandedIds = allIds;
  }

  return (
    <div className="flex flex-col h-full">
      {/* Search bar */}
      <div className="px-3 py-2.5 border-b border-sidebar-border shrink-0">
        <div className="relative">
          <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-sidebar-foreground/40 pointer-events-none" />
          <Input
            data-testid="input-tree-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search tables, schemas..."
            className="pl-7 pr-7 h-7 text-xs bg-sidebar-accent/30 border-sidebar-border text-sidebar-foreground placeholder:text-sidebar-foreground/40 focus-visible:ring-1 focus-visible:ring-sidebar-ring"
          />
          {search && (
            <button
              data-testid="button-clear-search"
              onClick={() => setSearch("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-sidebar-foreground/40 hover:text-sidebar-foreground transition-colors"
            >
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      {/* Tree */}
      <div className="flex-1 overflow-y-auto py-2 px-1" role="tree" aria-label="Data Lake hierarchy">
        {displayRoot ? (
          <TreeNodeRow
            node={displayRoot}
            depth={0}
            selectedId={selectedId}
            expandedIds={effectiveExpandedIds}
            onToggle={handleToggle}
            onSelectNode={onSelectNode}
          />
        ) : (
          <div className="px-4 py-6 text-center text-xs text-sidebar-foreground/40">
            No results for "{search}"
          </div>
        )}
      </div>
    </div>
  );
}
