/**
 * Data adapter functions for the Data Lake Schema Explorer.
 * Handles loading, transforming, and querying database_log and metadata_log JSON files.
 */

export type NodeType = "root" | "layer" | "main-database" | "sub-database" | "schema" | "table";

export interface TreeNode {
  id: string;
  name: string;
  type: NodeType;
  lastFetched?: string;
  children?: TreeNode[];
  path: string[];
}

export interface TableField {
  field: string;
  datatype: string;
  meaning?: string;
  nullable?: string;
  value?: string;
}

export interface MachineInfo {
  name?: string;
  location?: string;
  owner?: string;
  sourceType?: string;
  refresh?: string;
}

export interface TableInfo {
  database?: string;
  schema?: string;
  table?: string;
  description?: string;
  users?: string;
}

export interface TableMetadata {
  machine?: MachineInfo;
  table?: TableInfo;
  fields?: TableField[];
  updated_at?: string;
}

export interface MetadataLog {
  [key: string]: TableMetadata;
}

export interface RawNode {
  name: string;
  type: string;
  lastFetched?: string;
  lastScanTime?: string;
  children?: RawNode[];
}

export interface DataLakeConfig {
  layers: {
    name: string;
    label: string;
    color: string;
    databaseLog: RawNode;
  }[];
}

/**
 * Recursively transforms a raw JSON node tree into typed TreeNodes.
 * Assigns a unique ID and path to each node.
 */
function transformNode(raw: RawNode, path: string[]): TreeNode {
  const currentPath = [...path, raw.name];
  return {
    id: currentPath.join("."),
    name: raw.name,
    type: raw.type as NodeType,
    lastFetched: raw.lastFetched,
    path: currentPath,
    children: raw.children
      ? raw.children.map((child) => transformNode(child, currentPath))
      : undefined,
  };
}

/**
 * Wraps a database_log root node into a named layer node so
 * multiple layers (Bronze, Silver, etc.) can coexist under one tree.
 */
export function buildLayerNode(
  layerName: string,
  layerLabel: string,
  databaseLog: RawNode
): TreeNode {
  const layerId = layerName;
  return {
    id: layerId,
    name: layerLabel,
    type: "layer",
    path: [layerName],
    children: databaseLog.children?.map((child) =>
      transformNode(child, [layerName])
    ),
  };
}

/**
 * Builds the full Data Lake tree from one or more layer configs.
 * Root → Layers → Databases → Sub-databases → Schemas → Tables
 */
export function buildDataLakeTree(layers: { name: string; label: string; databaseLog: RawNode }[]): TreeNode {
  return {
    id: "data-lake",
    name: "Data Lake",
    type: "root",
    path: [],
    children: layers.map((l) => buildLayerNode(l.name, l.label, l.databaseLog)),
  };
}

/**
 * Resolves metadata for a table using a three-tier fallback strategy:
 * 1. Exact match:   "mainDb.subDb.schema.table"
 * 2. EndsWith match: keys ending with ".tableName"
 * 3. Partial match: keys that include "tableName"
 */
export function resolveMetadata(
  metadata: MetadataLog,
  path: string[]
): TableMetadata | null {
  if (!metadata || path.length < 2) return null;

  const tableName = path[path.length - 1];
  const keys = Object.keys(metadata);

  // Build candidates from path segments (skip the layer prefix at index 0)
  const pathWithoutLayer = path.slice(1);
  const exactKey = pathWithoutLayer.join(".");

  // 1. Exact match
  if (metadata[exactKey]) return metadata[exactKey];

  // 2. Try all sub-paths (e.g., db.subdb.schema.table, subdb.schema.table, schema.table)
  for (let start = 1; start < pathWithoutLayer.length; start++) {
    const candidate = pathWithoutLayer.slice(start).join(".");
    if (metadata[candidate]) return metadata[candidate];
  }

  // 3. EndsWith: key ends with ".tableName"
  const endsWith = keys.find((k) => k.endsWith(`.${tableName}`));
  if (endsWith) return metadata[endsWith];

  // 4. Partial match: key includes tableName anywhere
  const partial = keys.find((k) => k.includes(tableName));
  if (partial) return metadata[partial];

  return null;
}

/**
 * Flattens the entire tree to find all table nodes — used for search.
 */
export function flattenTables(node: TreeNode): TreeNode[] {
  if (node.type === "table") return [node];
  if (!node.children) return [];
  return node.children.flatMap(flattenTables);
}

/**
 * Filters the tree to only include branches that match the search query.
 * Returns null if neither the node nor any descendant matches.
 */
export function filterTree(node: TreeNode, query: string): TreeNode | null {
  const q = query.toLowerCase().trim();
  if (!q) return node;

  const nameMatch = node.name.toLowerCase().includes(q);

  if (node.type === "table") {
    return nameMatch ? node : null;
  }

  const filteredChildren = (node.children ?? [])
    .map((child) => filterTree(child, query))
    .filter((c): c is TreeNode => c !== null);

  if (nameMatch || filteredChildren.length > 0) {
    return { ...node, children: filteredChildren };
  }

  return null;
}

/**
 * Counts total tables in the tree.
 */
export function countTables(node: TreeNode): number {
  if (node.type === "table") return 1;
  return (node.children ?? []).reduce((acc, c) => acc + countTables(c), 0);
}

/**
 * Returns a readable display name for a node type.
 */
export function nodeTypeLabel(type: NodeType): string {
  switch (type) {
    case "root": return "Data Lake";
    case "layer": return "Layer";
    case "main-database": return "Database";
    case "sub-database": return "Sub-Database";
    case "schema": return "Schema";
    case "table": return "Table";
    default: return type;
  }
}
