import { describe, expect, it } from "vitest";
import {
  DEFAULT_WORKFLOW,
  getWorkflowRunError,
  isWorkflowGraph,
  isWorkflowRunRequest,
  MAX_WORKFLOW_INPUT_LENGTH,
  type DecisionNode,
} from "./workflow";

function createNode(id: string): DecisionNode {
  return {
    id,
    type: "decision",
    position: { x: 0, y: 0 },
    data: { label: id, prompt: `Evaluate ${id}` },
  };
}

describe("workflow validation", () => {
  it("accepts the starter graph and terminal branches", () => {
    expect(isWorkflowGraph(DEFAULT_WORKFLOW)).toBe(true);
    expect(getWorkflowRunError(DEFAULT_WORKFLOW)).toBeNull();
  });

  it("rejects blank labels and prompts", () => {
    const blankLabel = structuredClone(DEFAULT_WORKFLOW);
    blankLabel.nodes[0].data.label = "  ";
    expect(isWorkflowGraph(blankLabel)).toBe(false);

    const blankPrompt = structuredClone(DEFAULT_WORKFLOW);
    blankPrompt.nodes[0].data.prompt = "  ";
    expect(isWorkflowGraph(blankPrompt)).toBe(false);
  });

  it("requires exactly one starting node", () => {
    const graph = {
      ...structuredClone(DEFAULT_WORKFLOW),
      nodes: [...structuredClone(DEFAULT_WORKFLOW.nodes), createNode("extra-root")],
    };

    expect(getWorkflowRunError(graph)).toMatch(/exactly one starting node/);
  });

  it("rejects cycles reachable from the starting node", () => {
    const graph = structuredClone(DEFAULT_WORKFLOW);
    graph.edges.push({
      id: "cycle",
      source: "priority-route",
      sourceHandle: "yes",
      target: "urgent-check",
    });

    expect(getWorkflowRunError(graph)).toMatch(/loop/);
  });

  it("rejects unreachable decision nodes, including isolated cycles", () => {
    const graph = structuredClone(DEFAULT_WORKFLOW);
    graph.nodes.push(createNode("orphan-a"), createNode("orphan-b"));
    graph.edges.push(
      { id: "orphan-a-to-b", source: "orphan-a", sourceHandle: "yes", target: "orphan-b" },
      { id: "orphan-b-to-a", source: "orphan-b", sourceHandle: "yes", target: "orphan-a" },
    );

    expect(getWorkflowRunError(graph)).toMatch(/reachable from the starting node/);
  });

  it("accepts bounded run context and rejects oversized input", () => {
    expect(isWorkflowRunRequest({ graph: DEFAULT_WORKFLOW, input: "Support request" })).toBe(true);
    expect(
      isWorkflowRunRequest({
        graph: DEFAULT_WORKFLOW,
        input: "x".repeat(MAX_WORKFLOW_INPUT_LENGTH + 1),
      }),
    ).toBe(false);
    expect(isWorkflowRunRequest({ graph: DEFAULT_WORKFLOW })).toBe(false);
  });
});
