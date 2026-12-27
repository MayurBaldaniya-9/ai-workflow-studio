import type { Edge, Node } from "@xyflow/react";

export type DecisionAnswer = "YES" | "NO";
export type RunStatus = "queued" | "running" | "completed" | "failed";
export type DecisionNodeStatus = "idle" | "active" | "complete" | "error";

export type DecisionNodeData = {
  label: string;
  prompt: string;
  status?: DecisionNodeStatus;
  lastAnswer?: DecisionAnswer;
};

export type DecisionNode = Node<DecisionNodeData, "decision">;
export type WorkflowEdge = Edge;

export type WorkflowGraph = {
  nodes: DecisionNode[];
  edges: WorkflowEdge[];
};

export const MAX_WORKFLOW_INPUT_LENGTH = 4000;

export type WorkflowRunRequest = {
  graph: WorkflowGraph;
  input: string;
};

export type ExecutionLog = {
  nodeId: string;
  nodeLabel: string;
  answer: DecisionAnswer;
  branch: DecisionAnswer;
  timestamp: string;
};

export type ExecutionSnapshot = {
  id: string;
  status: RunStatus;
  logs: ExecutionLog[];
  currentNodeId: string | null;
  error?: string;
  startedAt: string;
  finishedAt?: string;
};

export const DEFAULT_WORKFLOW: WorkflowGraph = {
  nodes: [
    {
      id: "support-check",
      type: "decision",
      position: { x: 90, y: 170 },
      data: {
        label: "Support request?",
        prompt:
          "Is this message asking for help with a product, account, or technical issue? Answer YES or NO.",
      },
    },
    {
      id: "urgent-check",
      type: "decision",
      position: { x: 500, y: 35 },
      data: {
        label: "Needs urgent care?",
        prompt:
          "Does this support request describe an outage, security concern, or urgent blocker? Answer YES or NO.",
      },
    },
    {
      id: "sales-check",
      type: "decision",
      position: { x: 500, y: 330 },
      data: {
        label: "Ready to buy?",
        prompt:
          "Does this message show clear intent to purchase or ask about pricing? Answer YES or NO.",
      },
    },
    {
      id: "priority-route",
      type: "decision",
      position: { x: 900, y: -35 },
      data: {
        label: "Priority queue",
        prompt:
          "Should this case be routed to the priority response queue? Answer YES or NO.",
      },
    },
    {
      id: "sales-route",
      type: "decision",
      position: { x: 900, y: 300 },
      data: {
        label: "Sales qualified?",
        prompt:
          "Is this prospect a good fit for a sales follow-up? Answer YES or NO.",
      },
    },
  ],
  edges: [
    {
      id: "support-yes",
      source: "support-check",
      sourceHandle: "yes",
      target: "urgent-check",
      label: "YES",
      type: "smoothstep",
      animated: false,
    },
    {
      id: "support-no",
      source: "support-check",
      sourceHandle: "no",
      target: "sales-check",
      label: "NO",
      type: "smoothstep",
      animated: false,
    },
    {
      id: "urgent-yes",
      source: "urgent-check",
      sourceHandle: "yes",
      target: "priority-route",
      label: "YES",
      type: "smoothstep",
      animated: false,
    },
    {
      id: "sales-yes",
      source: "sales-check",
      sourceHandle: "yes",
      target: "sales-route",
      label: "YES",
      type: "smoothstep",
      animated: false,
    },
  ],
};

export function isWorkflowGraph(value: unknown): value is WorkflowGraph {
  if (!value || typeof value !== "object") return false;
  const graph = value as Partial<WorkflowGraph>;
  if (
    !Array.isArray(graph.nodes) ||
    !Array.isArray(graph.edges) ||
    graph.nodes.length === 0 ||
    graph.nodes.length > 50 ||
    graph.edges.length > 200
  ) {
    return false;
  }

  const ids = new Set<string>();
  for (const node of graph.nodes) {
    if (
      !node ||
      typeof node.id !== "string" ||
      !node.id ||
      node.id.length > 120 ||
      ids.has(node.id) ||
      node.type !== "decision" ||
      !node.position ||
      !Number.isFinite(node.position.x) ||
      !Number.isFinite(node.position.y) ||
      !node.data ||
      typeof node.data.label !== "string" ||
      node.data.label.trim().length === 0 ||
      node.data.label.length > 70 ||
      typeof node.data.prompt !== "string" ||
      node.data.prompt.trim().length === 0 ||
      node.data.prompt.length > 4000
    ) {
      return false;
    }
    ids.add(node.id);
  }

  const edgeIds = new Set<string>();
  const branches = new Set<string>();
  for (const edge of graph.edges) {
    if (
      !edge ||
      typeof edge.id !== "string" ||
      !edge.id ||
      edge.id.length > 240 ||
      edgeIds.has(edge.id) ||
      typeof edge.source !== "string" ||
      typeof edge.target !== "string" ||
      edge.source === edge.target ||
      !ids.has(edge.source) ||
      !ids.has(edge.target) ||
      (edge.sourceHandle !== "yes" && edge.sourceHandle !== "no")
    ) {
      return false;
    }
    const branch = `${edge.source}:${edge.sourceHandle}`;
    if (branches.has(branch)) return false;
    edgeIds.add(edge.id);
    branches.add(branch);
  }
  return true;
}

export function isWorkflowRunRequest(value: unknown): value is WorkflowRunRequest {
  if (!value || typeof value !== "object") return false;
  const request = value as Partial<WorkflowRunRequest>;
  return (
    typeof request.input === "string" &&
    request.input.length <= MAX_WORKFLOW_INPUT_LENGTH &&
    isWorkflowGraph(request.graph)
  );
}

export function getWorkflowRunError(graph: WorkflowGraph): string | null {
  if (graph.nodes.length === 0) return "Add at least one decision node before running the workflow.";
  if (graph.nodes.length > 50) return "Workflows can contain at most 50 decision nodes.";

  const incomingNodeIds = new Set(graph.edges.map((edge) => edge.target));
  const roots = graph.nodes.filter((node) => !incomingNodeIds.has(node.id));
  if (roots.length !== 1) {
    return "A workflow must have exactly one starting node. Connect or remove extra starting nodes.";
  }

  const outgoingEdges = new Map<string, WorkflowEdge[]>();
  for (const edge of graph.edges) {
    const outgoing = outgoingEdges.get(edge.source) ?? [];
    outgoing.push(edge);
    outgoingEdges.set(edge.source, outgoing);
  }

  const states = new Map<string, "visiting" | "visited">();
  const visit = (nodeId: string): boolean => {
    const state = states.get(nodeId);
    if (state === "visiting") return false;
    if (state === "visited") return true;

    states.set(nodeId, "visiting");
    for (const edge of outgoingEdges.get(nodeId) ?? []) {
      if (!visit(edge.target)) return false;
    }
    states.set(nodeId, "visited");
    return true;
  };

  if (!visit(roots[0].id)) return "This workflow contains a loop. Remove the connection that creates the cycle.";
  if (states.size !== graph.nodes.length) {
    return "Every decision must be reachable from the starting node. Connect or remove isolated nodes.";
  }
  return null;
}
