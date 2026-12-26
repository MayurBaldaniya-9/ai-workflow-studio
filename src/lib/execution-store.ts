import type { ExecutionSnapshot } from "@/lib/workflow";

type ExecutionStore = Map<string, ExecutionSnapshot>;

const globalStore = globalThis as typeof globalThis & {
  __workflowExecutions?: ExecutionStore;
};

export const executionStore: ExecutionStore =
  globalStore.__workflowExecutions ?? new Map<string, ExecutionSnapshot>();

globalStore.__workflowExecutions = executionStore;
