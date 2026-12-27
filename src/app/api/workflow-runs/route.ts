import { randomUUID } from "node:crypto";
import { executionStore } from "@/lib/execution-store";
import { inngest } from "@/lib/inngest/client";
import { getWorkflowRunError, isWorkflowRunRequest } from "@/lib/workflow";

export async function POST(request: Request) {
  let graph: unknown;
  try {
    graph = await request.json();
  } catch {
    return Response.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }

  if (!isWorkflowRunRequest(graph)) {
    return Response.json(
      { error: "Workflow run request is invalid. Input must be 4,000 characters or fewer." },
      { status: 400 },
    );
  }

  const workflowError = getWorkflowRunError(graph.graph);
  if (workflowError) {
    return Response.json({ error: workflowError }, { status: 400 });
  }

  if (!process.env.OPENAI_API_KEY) {
    return Response.json(
      { error: "Add OPENAI_API_KEY to .env.local before running a workflow." },
      { status: 503 },
    );
  }

  const id = randomUUID();
  executionStore.set(id, {
    id,
    status: "queued",
    logs: [],
    currentNodeId: null,
    startedAt: new Date().toISOString(),
  });

  try {
    await inngest.send({
      name: "workflow/run",
      data: {
        executionId: id,
        nodes: graph.graph.nodes,
        edges: graph.graph.edges,
        input: graph.input,
      },
    });
  } catch (error) {
    const run = executionStore.get(id);
    if (run) {
      run.status = "failed";
      run.error =
        error instanceof Error ? error.message : "Could not queue workflow run.";
      run.finishedAt = new Date().toISOString();
    }
    return Response.json({ error: "Could not queue workflow in Inngest." }, { status: 502 });
  }

  return Response.json({ id });
}
