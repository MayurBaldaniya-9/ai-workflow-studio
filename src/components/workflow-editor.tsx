"use client";

import {
  addEdge,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useEdgesState,
  useNodesState,
  type Connection,
  type NodeProps,
} from "@xyflow/react";
import {
  ArrowDownToLine,
  ArrowRight,
  Braces,
  Check,
  ChevronDown,
  CircleHelp,
  Clock3,
  FileJson2,
  GitBranch,
  LoaderCircle,
  MessageSquareText,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Upload,
  Workflow,
  X,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Handle, Position } from "@xyflow/react";
import { Button } from "@/components/ui/button";
import {
  DEFAULT_WORKFLOW,
  getWorkflowRunError,
  isWorkflowGraph,
  MAX_WORKFLOW_INPUT_LENGTH,
  type DecisionNode,
  type DecisionNodeData,
  type ExecutionSnapshot,
  type WorkflowEdge,
  type WorkflowGraph,
} from "@/lib/workflow";

const STORAGE_KEY = "branchboard-workflow-v1";

function DecisionCard({ data, selected }: NodeProps<DecisionNode>) {
  const status = data.status ?? "idle";

  return (
    <article
      className={`decision-card ${selected ? "is-selected" : ""} status-${status}`}
    >
      <Handle type="target" position={Position.Left} className="node-handle input-handle" />
      <div className="decision-card-top">
        <span className="node-icon"><Sparkles size={15} /></span>
        <span className="node-kind">AI DECISION</span>
        <span className="node-number">YES / NO</span>
      </div>
      <div className="decision-card-title">{data.label || "Untitled decision"}</div>
      <div className="decision-card-prompt">{data.prompt || "Add a prompt in node settings."}</div>
      <div className="decision-card-footer">
        <span className={`node-status-dot ${status}`} />
        <span>{status === "active" ? "Thinking…" : status === "complete" ? `Answered ${data.lastAnswer}` : status === "error" ? "Needs attention" : "Ready to evaluate"}</span>
        <MessageSquareText size={13} className="node-prompt-icon" />
      </div>
      <Handle
        type="source"
        position={Position.Right}
        id="yes"
        className="node-handle yes-handle"
        style={{ top: "38%" }}
      />
      <Handle
        type="source"
        position={Position.Right}
        id="no"
        className="node-handle no-handle"
        style={{ top: "68%" }}
      />
      <span className="handle-label yes-label">YES</span>
      <span className="handle-label no-label">NO</span>
    </article>
  );
}

const nodeTypes = { decision: DecisionCard };

function cleanGraph(nodes: DecisionNode[], edges: WorkflowEdge[]): WorkflowGraph {
  return {
    nodes: nodes.map(({ id, position, data }) => ({
      id,
      type: "decision",
      position,
      data: { label: data.label, prompt: data.prompt },
    })),
    edges: edges.map(({ id, source, sourceHandle, target, label, type }) => ({
      id,
      source,
      sourceHandle,
      target,
      label,
      type: type ?? "smoothstep",
    })),
  };
}

function Editor() {
  const [nodes, setNodes, onNodesChange] = useNodesState<DecisionNode>(DEFAULT_WORKFLOW.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<WorkflowEdge>(DEFAULT_WORKFLOW.edges);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>("support-check");
  const [activePanel, setActivePanel] = useState<"settings" | "runs">("settings");
  const [run, setRun] = useState<ExecutionSnapshot | null>(null);
  const [runInput, setRunInput] = useState("");
  const [notice, setNotice] = useState("");
  const [isRunning, setIsRunning] = useState(false);
  const [isHydrated, setIsHydrated] = useState(false);
  const [saveState, setSaveState] = useState<"loading" | "saved" | "saving" | "error">("loading");
  const fileInput = useRef<HTMLInputElement>(null);

  const selectedNode = nodes.find((node) => node.id === selectedNodeId) ?? null;
  const decisionCount = nodes.length;
  const serializedGraph = useMemo(
    () => JSON.stringify(cleanGraph(nodes, edges)),
    [edges, nodes],
  );

  useEffect(() => {
    let restoredGraph: WorkflowGraph | null = null;
    let loadError: string | null = null;
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed: unknown = JSON.parse(saved);
        if (isWorkflowGraph(parsed)) {
          restoredGraph = parsed;
        } else {
          loadError = "Saved workflow is invalid. The starter workflow has been restored.";
        }
      }
    } catch {
      loadError = "Saved workflow could not be loaded. The starter workflow has been restored.";
    }

    const timer = window.setTimeout(() => {
      if (restoredGraph) {
        setNodes(restoredGraph.nodes);
        setEdges(restoredGraph.edges);
        setSelectedNodeId(restoredGraph.nodes[0]?.id ?? null);
      }
      if (loadError) setNotice(loadError);
      setIsHydrated(true);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [setEdges, setNodes]);

  useEffect(() => {
    if (!isHydrated) return;
    const savingTimer = window.setTimeout(() => setSaveState("saving"), 0);
    const timer = window.setTimeout(() => {
      try {
        window.localStorage.setItem(STORAGE_KEY, serializedGraph);
        setSaveState("saved");
      } catch {
        setSaveState("error");
        setNotice("Workflow could not be saved in this browser. Export a JSON backup to keep your changes.");
      }
    }, 350);
    return () => {
      window.clearTimeout(savingTimer);
      window.clearTimeout(timer);
    };
  }, [isHydrated, serializedGraph]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(""), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const nodeTypesById = useMemo(
    () => new Map(nodes.map((node) => [node.id, node])),
    [nodes],
  );

  const onConnect = useCallback(
    (connection: Connection) => {
      if (!connection.source || !connection.target || connection.source === connection.target) return;
      const branch = connection.sourceHandle === "no" ? "no" : "yes";
      if (edges.some((edge) => edge.source === connection.source && edge.sourceHandle === branch)) {
        setNotice(`This node already has a ${branch.toUpperCase()} path. Remove it before reconnecting.`);
        return;
      }
      setEdges((current) =>
        addEdge(
          {
            ...connection,
            sourceHandle: branch,
            id: `${connection.source}-${branch}-${connection.target}`,
            label: branch.toUpperCase(),
            type: "smoothstep",
            animated: false,
          },
          current,
        ),
      );
    },
    [edges, setEdges],
  );

  const addNode = () => {
    if (nodes.length >= 50) {
      setNotice("Workflows can contain at most 50 decision nodes.");
      return;
    }
    const nextNumber = nodes.length + 1;
    const id = `decision-${crypto.randomUUID().slice(0, 8)}`;
    const node: DecisionNode = {
      id,
      type: "decision",
      position: { x: 180 + (nextNumber % 3) * 90, y: 120 + nextNumber * 70 },
      data: {
        label: `Decision ${nextNumber}`,
        prompt: "Describe the condition to evaluate. The model must answer YES or NO.",
      },
    };
    setNodes((current) => [...current, node]);
    setSelectedNodeId(id);
    setActivePanel("settings");
  };

  const updateSelected = (field: keyof DecisionNodeData, value: string) => {
    if (!selectedNodeId) return;
    setNodes((current) =>
      current.map((node) =>
        node.id === selectedNodeId
          ? { ...node, data: { ...node.data, [field]: value } }
          : node,
      ),
    );
  };

  const handleRun = useCallback(async () => {
    if (isRunning) return;
    const graph = cleanGraph(nodes, edges);
    const workflowError = getWorkflowRunError(graph);
    if (workflowError) {
      setNotice(workflowError);
      return;
    }

    setIsRunning(true);
    setRun(null);
    setNotice("");
    setNodes((current) =>
      current.map((node) => ({ ...node, data: { ...node.data, status: "idle", lastAnswer: undefined } })),
    );
    setEdges((current) => current.map((edge) => ({ ...edge, animated: false, className: "" })));

    try {
      const startResponse = await fetch("/api/workflow-runs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ graph, input: runInput }),
      });
      const startData: unknown = await startResponse.json();
      if (!startResponse.ok) {
        const message =
          typeof startData === "object" &&
          startData !== null &&
          "error" in startData &&
          typeof startData.error === "string"
            ? startData.error
            : "Could not start workflow.";
        throw new Error(message);
      }
      if (
        typeof startData !== "object" ||
        startData === null ||
        !("id" in startData) ||
        typeof startData.id !== "string"
      ) {
        throw new Error("The server returned an invalid run id.");
      }

      setActivePanel("runs");
      for (let attempt = 0; attempt < 180; attempt += 1) {
        const response = await fetch(`/api/workflow-runs/${startData.id}`, { cache: "no-store" });
        const snapshot: unknown = await response.json();
        if (!response.ok || !isExecutionSnapshot(snapshot)) {
          throw new Error("Could not read the workflow execution status.");
        }
        setRun(snapshot);
        setNodes((current) =>
          current.map((node) => {
            const log = snapshot.logs.find((entry) => entry.nodeId === node.id);
            return {
              ...node,
              data: {
                ...node.data,
                status:
                  snapshot.status === "failed" && snapshot.currentNodeId === node.id
                    ? "error"
                    : snapshot.currentNodeId === node.id
                    ? "active"
                    : log
                      ? "complete"
                      : "idle",
                lastAnswer: log?.answer,
              },
            };
          }),
        );
        setEdges((current) =>
          current.map((edge) => ({
            ...edge,
            animated: snapshot.currentNodeId === edge.source,
            className:
              snapshot.logs.some(
                (entry) =>
                  entry.nodeId === edge.source &&
                  edge.sourceHandle === entry.answer.toLowerCase(),
              )
                ? "edge-taken"
                : "",
          })),
        );
        if (snapshot.status === "completed" || snapshot.status === "failed") {
          if (snapshot.status === "failed") {
            setNotice(snapshot.error ?? "This run failed. Update your settings and try again.");
          }
          return;
        }
        await new Promise((resolve) => window.setTimeout(resolve, 750));
      }
      throw new Error("Workflow is taking too long. Check the Inngest dev server and retry.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Workflow could not be started.");
    } finally {
      setIsRunning(false);
    }
  }, [edges, isRunning, nodes, runInput, setEdges, setNodes]);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (
        event.key !== "Enter" ||
        (!event.metaKey && !event.ctrlKey) ||
        isRunning ||
        nodes.length === 0
      ) {
        return;
      }
      event.preventDefault();
      void handleRun();
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [handleRun, isRunning, nodes.length]);

  const exportGraph = () => {
    const blob = new Blob([JSON.stringify(cleanGraph(nodes, edges), null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "branchboard-workflow.json";
    anchor.click();
    URL.revokeObjectURL(url);
    setNotice("Workflow exported as JSON.");
  };

  const importGraph = async (file?: File) => {
    if (!file) return;
    try {
      const imported: unknown = JSON.parse(await file.text());
      if (!isWorkflowGraph(imported)) {
        throw new Error("This file is not a valid workflow graph.");
      }
      setNodes(imported.nodes);
      setEdges(imported.edges);
      setSelectedNodeId(imported.nodes[0]?.id ?? null);
      setRun(null);
      setNotice("Workflow imported.");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not import workflow.");
    } finally {
      if (fileInput.current) fileInput.current.value = "";
    }
  };

  const clearCanvas = () => {
    if (!window.confirm("Clear all decision nodes and connections?")) return;
    setNodes([]);
    setEdges([]);
    setSelectedNodeId(null);
    setRun(null);
  };

  const flowEdges = useMemo(
    () =>
      edges.map((edge) => ({
        ...edge,
        labelStyle: { fill: edge.sourceHandle === "no" ? "#d27651" : "#438a70", fontWeight: 700, fontSize: 10 },
        labelBgStyle: { fill: "#fffefa", fillOpacity: 0.96 },
        style: { stroke: edge.className === "edge-taken" ? "#56b393" : "#cfcfc3", strokeWidth: edge.className === "edge-taken" ? 2.5 : 1.5 },
      })),
    [edges],
  );

  return (
    <main className="studio-shell">
      <header className="topbar">
        <div className="brand-lockup">
          <div className="brand-mark"><Workflow size={19} strokeWidth={2.2} /></div>
          <div>
            <div className="brand-name">branchboard<span>.</span></div>
            <div className="brand-caption">AI workflow studio</div>
          </div>
        </div>
        <div className="topbar-divider" />
        <div className="workflow-title">
          <span className="workflow-title-icon"><GitBranch size={15} /></span>
          <span>Support triage</span>
          <span className={`saved-badge save-${saveState}`}><span />{saveState === "loading" ? "Loading" : saveState === "saving" ? "Saving…" : saveState === "error" ? "Save failed" : "Saved"}</span>
        </div>
        <div className="topbar-spacer" />
        <div className="topbar-actions">
          <div className="dev-status"><span className="online-dot" /> Inngest configured</div>
          <Button variant="outline" className="toolbar-button" onClick={exportGraph}>
            <ArrowDownToLine size={15} /> Export
          </Button>
          <input
            ref={fileInput}
            className="visually-hidden"
            type="file"
            accept="application/json,.json"
            onChange={(event) => void importGraph(event.target.files?.[0])}
          />
          <Button variant="outline" className="toolbar-button import-button" onClick={() => fileInput.current?.click()}>
            <Upload size={15} /> Import
          </Button>
          <Button className="run-button" onClick={() => void handleRun()} disabled={isRunning || nodes.length === 0}>
            {isRunning ? <LoaderCircle size={16} className="spin" /> : <Play size={15} fill="currentColor" />}
            {isRunning ? "Running" : "Run workflow"}
            {!isRunning && <span className="run-shortcut">Ctrl / ⌘ ↵</span>}
          </Button>
        </div>
      </header>

      <div className="workspace">
        <aside className="left-rail">
          <div className="rail-section-label">BUILD</div>
          <button className="tool-card active" onClick={addNode}>
            <span className="tool-icon decision-tool"><Sparkles size={16} /></span>
            <span className="tool-copy"><strong>AI decision</strong><small>Ask a yes / no question</small></span>
            <Plus size={15} className="tool-add" />
          </button>
          <div className="rail-note"><CircleHelp size={14} /><span>Connect the YES and NO handles to shape your decision tree.</span></div>

          <div className="rail-separator" />
          <div className="rail-section-label">YOUR FLOW</div>
          <div className="flow-summary">
            <div className="summary-icon"><GitBranch size={15} /></div>
            <div><strong>Support triage</strong><small>{decisionCount} decisions · {edges.length} paths</small></div>
            <ChevronDown size={14} className="summary-chevron" />
          </div>
          <div className="rail-bottom">
            <div className="engine-card">
              <div className="engine-orb"><Zap size={14} fill="currentColor" /></div>
              <div><strong>Powered by Inngest</strong><small>Durable step execution</small></div>
              <span className="engine-live" />
            </div>
            <div className="user-chip"><div className="avatar">M</div><div><strong>My workspace</strong><small>Private workspace</small></div><ChevronDown size={14} /></div>
          </div>
        </aside>

        <section className="canvas-column">
          <div className="canvas-toolbar">
            <div className="canvas-breadcrumb"><span>Workflows</span><ArrowRight size={13} /><strong>Support triage</strong></div>
            <div className="canvas-toolbar-right">
              <span className="canvas-hint">Drag canvas to pan</span>
              <button className="text-icon-button" aria-label="Clear workflow" onClick={clearCanvas}><RotateCcw size={14} /></button>
            </div>
          </div>
          <div className="flow-canvas">
            <div className="canvas-intro">
              <div className="canvas-overline"><span /> VISUAL DECISION FLOW</div>
              <h1>Route every request.<br /><span>Make smarter decisions.</span></h1>
              <p>Each node asks AI a question. Your YES / NO paths do the rest.</p>
            </div>
            <ReactFlow
              nodes={nodes}
              edges={flowEdges}
              nodeTypes={nodeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onNodeClick={(_, node) => {
                setSelectedNodeId(node.id);
                setActivePanel("settings");
              }}
              onPaneClick={() => setSelectedNodeId(null)}
              fitView
              fitViewOptions={{ padding: 0.35 }}
              minZoom={0.25}
              maxZoom={1.5}
              defaultEdgeOptions={{ type: "smoothstep" }}
              proOptions={{ hideAttribution: true }}
              deleteKeyCode={["Backspace", "Delete"]}
              className="workflow-flow"
            >
              <Background variant={BackgroundVariant.Dots} gap={22} size={1} color="#d9d9cf" />
              <Controls position="bottom-left" showInteractive={false} />
              <MiniMap
                position="bottom-right"
                pannable
                zoomable
                nodeColor={(node) => {
                  const status = (node.data as DecisionNodeData).status;
                  return status === "complete" ? "#73b49b" : status === "active" ? "#d1a96c" : "#f7f6ef";
                }}
              />
            </ReactFlow>
            {nodes.length === 0 && (
              <div className="empty-canvas"><div className="empty-icon"><Sparkles size={22} /></div><strong>Your canvas is ready</strong><span>Add an AI decision to start building your flow.</span><Button onClick={addNode}><Plus size={15} /> Add first decision</Button></div>
            )}
          </div>
          <div className="canvas-footer">
            <div><span className={`footer-dot save-dot-${saveState}`} />{saveState === "loading" ? "Loading workflow…" : saveState === "saving" ? "Saving locally…" : saveState === "error" ? "Changes not saved" : "All changes saved locally"}</div>
            <div>{decisionCount} nodes <span className="footer-divider">·</span> {edges.length} connections <span className="footer-divider">·</span> {Math.max(1, decisionCount)} Inngest steps</div>
          </div>
        </section>

        <aside className="right-panel">
          <div className="panel-tabs">
            <button className={activePanel === "settings" ? "panel-tab active" : "panel-tab"} onClick={() => setActivePanel("settings")}><Braces size={14} /> Settings</button>
            <button className={activePanel === "runs" ? "panel-tab active" : "panel-tab"} onClick={() => setActivePanel("runs")}><Clock3 size={14} /> Runs{run && <span className={`tab-run-dot ${run.status}`} />}</button>
          </div>
          {activePanel === "settings" ? (
            <div className="settings-panel">
              {selectedNode ? (
                <>
                  <div className="panel-eyebrow">NODE SETTINGS</div>
                  <div className="selected-node-heading"><span className="selected-node-icon"><Sparkles size={16} /></span><div><strong>{selectedNode.data.label}</strong><small>AI decision node</small></div><button className="delete-node" aria-label="Delete node" onClick={() => {
                    setNodes((current) => current.filter((node) => node.id !== selectedNode.id));
                    setEdges((current) => current.filter((edge) => edge.source !== selectedNode.id && edge.target !== selectedNode.id));
                    setSelectedNodeId(null);
                  }}><X size={15} /></button></div>
                  <label className="field-label" htmlFor="node-label">Node name</label>
                  <input id="node-label" className="field-input" value={selectedNode.data.label} onChange={(event) => updateSelected("label", event.target.value)} maxLength={70} />
                  <div className="field-label-row"><label className="field-label" htmlFor="node-prompt">Decision prompt</label><span className="field-required">REQUIRED</span></div>
                  <textarea id="node-prompt" className="field-textarea" value={selectedNode.data.prompt} onChange={(event) => updateSelected("prompt", event.target.value)} maxLength={4000} placeholder="What should the AI evaluate?" />
                  <p className="field-help">Be clear and specific. The model is instructed to return only <strong>YES</strong> or <strong>NO</strong>.</p>
                  <div className="output-label">OUTPUT PATHS <span>Connect to another node</span></div>
                  <div className="output-row"><span className="branch-pill yes">YES</span><span>{edges.find((edge) => edge.source === selectedNode.id && edge.sourceHandle === "yes") ? nodeTypesById.get(edges.find((edge) => edge.source === selectedNode.id && edge.sourceHandle === "yes")!.target)?.data.label ?? "Unknown node" : "No connection"}</span><ArrowRight size={13} /></div>
                  <div className="output-row"><span className="branch-pill no">NO</span><span>{edges.find((edge) => edge.source === selectedNode.id && edge.sourceHandle === "no") ? nodeTypesById.get(edges.find((edge) => edge.source === selectedNode.id && edge.sourceHandle === "no")!.target)?.data.label ?? "Unknown node" : "No connection"}</span><ArrowRight size={13} /></div>
                </>
              ) : (
                <div className="no-selection"><div className="empty-icon small"><GitBranch size={18} /></div><strong>Workflow settings</strong><span>Select a decision node on the canvas to edit its prompt.</span><Button variant="outline" onClick={addNode}><Plus size={14} /> Add decision</Button></div>
              )}
              <div className="settings-tip"><div className="tip-icon"><CircleHelp size={15} /></div><div><strong>Build with branches</strong><span>Drag from the YES or NO dots on a node to connect its next decision.</span></div></div>
            </div>
          ) : (
            <div className="runs-panel">
              <div className="panel-eyebrow">EXECUTION LOG</div>
              <div className="run-input">
                <div className="field-label-row">
                  <label className="field-label" htmlFor="run-input">Input to evaluate</label>
                  <span className="field-required">{runInput.length}/{MAX_WORKFLOW_INPUT_LENGTH}</span>
                </div>
                <textarea
                  id="run-input"
                  className="field-textarea"
                  value={runInput}
                  onChange={(event) => setRunInput(event.target.value)}
                  maxLength={MAX_WORKFLOW_INPUT_LENGTH}
                  placeholder="Paste a message or request for the AI to evaluate…"
                />
                <p className="field-help">This context is evaluated against each node&apos;s decision prompt.</p>
              </div>
              {run ? (
                <>
                  <div className="run-overview">
                    <span className={`run-state-icon ${run.status}`}>{run.status === "completed" ? <Check size={15} /> : run.status === "failed" ? <X size={15} /> : run.status === "running" ? <LoaderCircle size={15} className="spin" /> : <Clock3 size={15} />}</span>
                    <div><strong>{run.status === "completed" ? "Workflow complete" : run.status === "failed" ? "Run failed" : run.status === "running" ? "Running workflow" : "Queued for execution"}</strong><small>{new Date(run.startedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · {run.logs.length} decisions</small></div>
                    {(run.status === "failed" || run.status === "completed") && <button className="retry-button" title="Run again" onClick={() => void handleRun()}><RotateCcw size={14} /></button>}
                  </div>
                  {run.error && <div className="run-error">{run.error}</div>}
                  <div className="log-list">
                    {run.logs.map((entry, index) => (
                      <div className="log-entry" key={`${entry.nodeId}-${index}`}>
                        <div className="log-index">{String(index + 1).padStart(2, "0")}</div>
                        <div className="log-line" />
                        <div className="log-content"><div className="log-node-name">{entry.nodeLabel}</div><div className="log-answer"><span className={`branch-pill ${entry.answer.toLowerCase()}`}>{entry.answer}</span><span>{entry.answer === "YES" ? "YES path selected" : "NO path selected"}</span></div></div>
                        <span className="log-time">{new Date(entry.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
                      </div>
                    ))}
                    {run.status === "running" && (
                      <div className="log-entry current">
                        <div className="log-index"><LoaderCircle size={13} className="spin" /></div><div className="log-line" />
                        <div className="log-content"><div className="log-node-name">{nodeTypesById.get(run.currentNodeId ?? "")?.data.label ?? "Evaluating decision…"}</div><div className="log-answer"><span className="thinking-dots"><i /><i /><i /></span><span>Thinking through the prompt</span></div></div>
                      </div>
                    )}
                    {run.status === "completed" && run.logs.length === 0 && <div className="no-logs">The workflow completed without evaluating any nodes.</div>}
                  </div>
                  <div className="run-id">RUN ID <span>{run.id.slice(0, 18)}…</span></div>
                </>
              ) : (
                <div className="no-runs"><div className="runs-icon"><FileJson2 size={20} /></div><strong>No runs yet</strong><span>Run this workflow to see the AI decisions, execution order, and chosen branches.</span><Button className="panel-run-button" onClick={() => void handleRun()} disabled={nodes.length === 0}><Play size={14} fill="currentColor" /> Run workflow</Button></div>
              )}
              <div className="runs-footer"><span className="footer-dot" /> Runs are powered by Inngest</div>
            </div>
          )}
        </aside>
      </div>
      {notice && <div className="toast-message" role="status"><span>{notice}</span><button aria-label="Dismiss message" onClick={() => setNotice("")}><X size={14} /></button></div>}
    </main>
  );
}

function isExecutionSnapshot(value: unknown): value is ExecutionSnapshot {
  if (!value || typeof value !== "object") return false;
  const snapshot = value as Partial<ExecutionSnapshot>;
  return (
    typeof snapshot.id === "string" &&
    (snapshot.status === "queued" ||
      snapshot.status === "running" ||
      snapshot.status === "completed" ||
      snapshot.status === "failed") &&
    Array.isArray(snapshot.logs) &&
    (snapshot.currentNodeId === null || typeof snapshot.currentNodeId === "string") &&
    typeof snapshot.startedAt === "string"
  );
}

export default function WorkflowEditor() {
  return (
    <ReactFlowProvider>
      <Editor />
    </ReactFlowProvider>
  );
}
