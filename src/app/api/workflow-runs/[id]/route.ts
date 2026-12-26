import { executionStore } from "@/lib/execution-store";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const run = executionStore.get(id);
  if (!run) {
    return Response.json({ error: "Workflow run not found." }, { status: 404 });
  }
  return Response.json(run);
}
