/**
 * Data adapter functions for the Data Lake Schema Explorer.
 * Handles loading, transforming, and querying database_log and metadata_log JSON files.
 */

export type NodeType = "root" | "layer" | "unavailable-layer" | "main-database" | "sub-database" | "schema" | "table";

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
 * Creates a placeholder layer node for a layer whose data file is not yet available.
 * The node is selectable so the details panel can show an informative message.
 */
export function buildUnavailableLayerNode(layerName: string, layerLabel: string): TreeNode {
  return {
    id: layerName,
    name: layerLabel,
    type: "unavailable-layer",
    path: [layerName],
    children: undefined,
  };
}

/**
 * Builds the full Data Lake tree from one or more layer configs.
 * Root → Layers → Databases → Sub-databases → Schemas → Tables
 * Layers with no data (databaseLog: null) become unavailable-layer placeholder nodes.
 */
export function buildDataLakeTree(layers: { name: string; label: string; databaseLog: RawNode | null }[]): TreeNode {
  return {
    id: "data-lake",
    name: "Data Lake",
    type: "root",
    path: [],
    children: layers.map((l) =>
      l.databaseLog
        ? buildLayerNode(l.name, l.label, l.databaseLog)
        : buildUnavailableLayerNode(l.name, l.label)
    ),
  };
}

/**
 * Scores how well a metadata key matches the given table path.
 *
 * Scoring strategy (higher = better match):
 *  - The final segment of both the key and the path must match (table name) — if not, score is 0.
 *  - Add +1 for every additional path segment that matches (schema, sub-db, db, etc.),
 *    comparing right-to-left so proximity to the table name matters most.
 *  - A full exact match (all segments identical) gets a bonus of +100.
 *
 * This handles cases where:
 *  - Schema names differ between the tree and metadata keys
 *  - Sub-database names differ
 *  - Multiple keys share the same table name (picks the one with the most matching context)
 */
function scoreMatch(keySegments: string[], pathSegments: string[]): number {
  if (keySegments.length === 0 || pathSegments.length === 0) return 0;

  // Table name (last segment) must match
  const keyTable = keySegments[keySegments.length - 1];
  const pathTable = pathSegments[pathSegments.length - 1];
  if (keyTable !== pathTable) return 0;

  let score = 1; // table name match

  // Compare remaining segments right-to-left
  const keyRev = [...keySegments].reverse().slice(1);
  const pathRev = [...pathSegments].reverse().slice(1);
  const minLen = Math.min(keyRev.length, pathRev.length);

  for (let i = 0; i < minLen; i++) {
    if (keyRev[i] === pathRev[i]) score++;
    else break; // stop at first mismatch going outward
  }

  // Full exact match bonus
  if (
    keySegments.length === pathSegments.length &&
    keySegments.every((s, i) => s === pathSegments[i])
  ) {
    score += 100;
  }

  return score;
}

/**
 * Resolves metadata for a table using a scored best-match strategy:
 *
 * 1. Normalizes the table path (strips layer prefix, lowercases).
 * 2. Scores every metadata key against the path segments.
 * 3. Returns the entry with the highest score (minimum score of 1 = table name match required).
 *
 * Handles mismatches in schema/sub-database names by picking the closest match.
 * Returns null only if no key shares the same table name.
 */
export function resolveMetadata(
  metadata: MetadataLog,
  path: string[]
): TableMetadata | null {
  if (!metadata || path.length < 2) return null;

  const keys = Object.keys(metadata);
  if (keys.length === 0) return null;

  // Strip the layer prefix (index 0) and normalize to lowercase
  const pathSegments = path.slice(1).map((s) => s.toLowerCase());

  let bestKey: string | null = null;
  let bestScore = 0;

  for (const key of keys) {
    // Normalize key: replace slashes and spaces with dots, lowercase
    const normalizedKey = key.replace(/[/\s]+/g, ".").toLowerCase();
    const keySegments = normalizedKey.split(".");

    const score = scoreMatch(keySegments, pathSegments);
    if (score > bestScore) {
      bestScore = score;
      bestKey = key;
    }
  }

  // Only return a match if at least the table name matched (score >= 1)
  return bestScore >= 1 && bestKey ? metadata[bestKey] : null;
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
