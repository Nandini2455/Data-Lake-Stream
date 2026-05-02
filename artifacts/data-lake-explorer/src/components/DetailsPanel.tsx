import { TreeNode, TableMetadata, nodeTypeLabel } from "@/lib/dataAdapter";
import { Badge } from "@/components/ui/badge";
import { Table2, Calendar, Tag, Users, MapPin, Clock, Cpu, Hash, Info, FileText } from "lucide-react";

interface DetailsPanelProps {
  selectedNode: TreeNode | null;
  metadata: TableMetadata | null;
}

function InfoRow({ icon, label, value }: { icon: React.ReactNode; label: string; value?: string }) {
  if (!value) return null;
  return (
    <div className="flex gap-2.5 items-start text-sm">
      <span className="shrink-0 mt-0.5 text-muted-foreground">{icon}</span>
      <span className="text-muted-foreground min-w-[90px] shrink-0 text-xs">{label}</span>
      <span className="text-foreground text-xs font-medium break-words">{value}</span>
    </div>
  );
}

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-4 text-center px-8">
      <div className="w-14 h-14 rounded-2xl bg-muted flex items-center justify-center">
        <Table2 size={26} className="text-muted-foreground" />
      </div>
      <div>
        <p className="font-medium text-foreground">No table selected</p>
        <p className="text-sm text-muted-foreground mt-1">
          Click a table in the tree to view its schema and metadata.
        </p>
      </div>
    </div>
  );
}

function DatatypeBadge({ type }: { type: string }) {
  const lower = type.toLowerCase();
  let color = "bg-muted text-muted-foreground";
  if (lower.startsWith("int") || lower === "bigint" || lower === "smallint" || lower === "tinyint" || lower === "numeric" || lower === "decimal" || lower === "float" || lower === "real") {
    color = "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300";
  } else if (lower.startsWith("varchar") || lower.startsWith("nvarchar") || lower === "text" || lower === "char" || lower === "nchar" || lower === "string") {
    color = "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300";
  } else if (lower.includes("date") || lower.includes("time") || lower === "timestamp") {
    color = "bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300";
  } else if (lower === "bit" || lower === "boolean" || lower === "bool") {
    color = "bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300";
  } else if (lower.includes("json") || lower.includes("xml") || lower.includes("binary") || lower.includes("varbinary")) {
    color = "bg-pink-100 text-pink-700 dark:bg-pink-900/40 dark:text-pink-300";
  }

  return (
    <span className={`inline-flex items-center text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded ${color}`}>
      {type}
    </span>
  );
}

function formatDate(dateStr?: string): string {
  if (!dateStr) return "";
  try {
    return new Date(dateStr).toLocaleString("en-US", {
      year: "numeric", month: "short", day: "numeric",
      hour: "2-digit", minute: "2-digit"
    });
  } catch {
    return dateStr;
  }
}

export function DetailsPanel({ selectedNode, metadata }: DetailsPanelProps) {
  if (!selectedNode || selectedNode.type !== "table") {
    return <EmptyState />;
  }

  // Build full path display
  const pathSegments = selectedNode.path.slice(1); // drop layer name
  const fullPath = pathSegments.join(" › ");

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 border-b border-border shrink-0">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
            <Table2 size={18} className="text-primary" />
          </div>
          <div className="min-w-0 flex-1">
            <h2
              data-testid="text-table-name"
              className="text-base font-semibold text-foreground truncate"
            >
              {selectedNode.name}
            </h2>
            <p
              data-testid="text-table-path"
              className="text-xs text-muted-foreground font-mono mt-0.5 truncate"
            >
              {fullPath}
            </p>
          </div>
          <Badge variant="outline" className="text-[10px] px-1.5 shrink-0">
            {nodeTypeLabel(selectedNode.type)}
          </Badge>
        </div>

        {selectedNode.lastFetched && (
          <div className="flex items-center gap-1.5 mt-2.5 text-xs text-muted-foreground">
            <Clock size={11} />
            <span>Last fetched: {formatDate(selectedNode.lastFetched)}</span>
          </div>
        )}
      </div>

      <div className="flex-1 overflow-y-auto">
        {metadata ? (
          <div className="p-6 space-y-6">
            {/* Table description */}
            {metadata.table?.description && (
              <div
                data-testid="section-description"
                className="bg-muted/50 border border-border rounded-lg p-4"
              >
                <div className="flex items-center gap-2 text-xs font-semibold text-foreground/70 uppercase tracking-wide mb-2">
                  <FileText size={12} />
                  Description
                </div>
                <p data-testid="text-description" className="text-sm text-foreground leading-relaxed">
                  {metadata.table.description}
                </p>
              </div>
            )}

            {/* Table info */}
            <div data-testid="section-table-info">
              <div className="flex items-center gap-2 text-xs font-semibold text-foreground/70 uppercase tracking-wide mb-3">
                <Info size={12} />
                Table Information
              </div>
              <div className="space-y-2 pl-1">
                <InfoRow icon={<Hash size={12} />} label="Database" value={metadata.table?.database} />
                <InfoRow icon={<Tag size={12} />} label="Schema" value={metadata.table?.schema} />
                <InfoRow icon={<Table2 size={12} />} label="Table" value={metadata.table?.table} />
                <InfoRow icon={<Users size={12} />} label="Users" value={metadata.table?.users} />
                <InfoRow icon={<Calendar size={12} />} label="Updated" value={metadata.updated_at} />
              </div>
            </div>

            {/* Machine info */}
            {metadata.machine && (
              <div data-testid="section-machine-info">
                <div className="flex items-center gap-2 text-xs font-semibold text-foreground/70 uppercase tracking-wide mb-3">
                  <Cpu size={12} />
                  Source / Machine
                </div>
                <div className="space-y-2 pl-1">
                  <InfoRow icon={<Cpu size={12} />} label="Machine" value={metadata.machine.name} />
                  <InfoRow icon={<MapPin size={12} />} label="Location" value={metadata.machine.location} />
                  <InfoRow icon={<Users size={12} />} label="Owner" value={metadata.machine.owner} />
                  <InfoRow icon={<Tag size={12} />} label="Source Type" value={metadata.machine.sourceType} />
                  <InfoRow icon={<Clock size={12} />} label="Refresh" value={metadata.machine.refresh} />
                </div>
              </div>
            )}

            {/* Fields/Columns */}
            {metadata.fields && metadata.fields.length > 0 && (
              <div data-testid="section-columns">
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-foreground/70 uppercase tracking-wide">
                    <Tag size={12} />
                    Columns
                    <span className="ml-1 text-[10px] font-mono bg-muted px-1.5 py-0.5 rounded text-muted-foreground normal-case tracking-normal">
                      {metadata.fields.length}
                    </span>
                  </div>
                </div>

                <div className="rounded-lg border border-border overflow-hidden">
                  <table className="w-full text-xs" data-testid="table-columns">
                    <thead>
                      <tr className="bg-muted/60 border-b border-border">
                        <th className="text-left px-3 py-2 font-semibold text-foreground/60 w-[35%]">Column</th>
                        <th className="text-left px-3 py-2 font-semibold text-foreground/60 w-[22%]">Type</th>
                        <th className="text-left px-3 py-2 font-semibold text-foreground/60">Meaning</th>
                        <th className="text-left px-3 py-2 font-semibold text-foreground/60 w-[12%]">Nullable</th>
                      </tr>
                    </thead>
                    <tbody>
                      {metadata.fields.map((field, idx) => (
                        <tr
                          key={field.field}
                          data-testid={`row-column-${idx}`}
                          className={`border-b border-border last:border-0 ${idx % 2 === 0 ? "" : "bg-muted/20"}`}
                        >
                          <td className="px-3 py-2 font-mono font-medium text-foreground/90">
                            {field.field}
                          </td>
                          <td className="px-3 py-2">
                            <DatatypeBadge type={field.datatype} />
                          </td>
                          <td className="px-3 py-2 text-muted-foreground">
                            {field.meaning ?? (
                              <span className="text-muted-foreground/40 italic">—</span>
                            )}
                          </td>
                          <td className="px-3 py-2">
                            {field.nullable === "No" ? (
                              <span className="text-orange-600 dark:text-orange-400 font-medium">No</span>
                            ) : field.nullable === "Yes" ? (
                              <span className="text-muted-foreground">Yes</span>
                            ) : (
                              <span className="text-muted-foreground/40">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* No metadata found */
          <div className="p-6 space-y-4">
            <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-lg p-4 text-sm text-amber-700 dark:text-amber-400">
              <p className="font-medium mb-1">No metadata available</p>
              <p className="text-xs opacity-80">
                This table does not have a matching entry in the metadata log.
                Path searched: <span className="font-mono">{selectedNode.path.slice(1).join(".")}</span>
              </p>
            </div>

            <div className="space-y-1.5 pl-1">
              <div className="text-xs text-muted-foreground">
                <span className="font-medium text-foreground">Table:</span> {selectedNode.name}
              </div>
              <div className="text-xs text-muted-foreground">
                <span className="font-medium text-foreground">Path:</span>{" "}
                <span className="font-mono">{selectedNode.path.slice(1).join(" › ")}</span>
              </div>
              {selectedNode.lastFetched && (
                <div className="text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">Last fetched:</span>{" "}
                  {formatDate(selectedNode.lastFetched)}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
