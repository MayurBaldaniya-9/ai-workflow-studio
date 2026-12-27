# Branchboard

Branchboard is a visual editor for AI decision workflows. Each decision prompt is evaluated by OpenAI and returns exactly `YES` or `NO`; Inngest runs one durable step per node and follows the matching connection.

Released under the MIT License; see [LICENSE](./LICENSE).

## Requirements

- Node.js 20.9 or newer
- An OpenAI API key

## Run locally

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env.local` and set `OPENAI_API_KEY`.

3. Start Next.js in one terminal:

   ```bash
   npm run dev
   ```

4. Start the Inngest development server in another terminal:

   ```bash
   npm run inngest:dev
   ```

5. Open [http://localhost:3000](http://localhost:3000). The Inngest dashboard is at [http://localhost:8288](http://localhost:8288).

## Editor

- Add decision nodes from the left rail and connect their `YES` / `NO` handles.
- Select a node to edit its name and prompt.
- Workflows are saved in this browser's local storage. Use **Import** and **Export** to move a workflow as JSON.
- The save indicator shows when the editor is loading, saving, or unable to save the current workflow.
- Use **Ctrl+Enter** (or **Command+Enter** on macOS) to start a run from the keyboard.
- Add a message or request in **Runs → Input to evaluate** to provide context to every decision node; this run input is not saved with the local workflow.
- Run status, selected paths, and node-by-node decisions appear in the **Runs** panel. A failed run can be retried from the panel.
- A workflow needs one starting node, and every node must be reachable from it. Missing YES or NO branches end that path; cycles are rejected before execution.

## Environment variables

| Variable | Required | Default | Description |
| --- | --- | --- | --- |
| `OPENAI_API_KEY` | Yes | — | Server-side OpenAI API key. Never expose this to the browser. |
| `OPENAI_MODEL` | No | `gpt-4o-mini` | OpenAI chat-completions model used for each node. |
| `INNGEST_DEV` | Local only | `1` | Enables the local Inngest CLI. Remove it when connecting to Inngest Cloud. |

## Architecture notes

- `/api/inngest` serves the Inngest function endpoint.
- Each model decision is a named Inngest `step.run`; execution follows the corresponding source handle.
- The optional run input is limited to 4,000 characters and is treated as untrusted data by the model.
- Live run snapshots are held in process memory for this local-first prototype. Use a shared persistent store for execution status and logs before deploying multiple server instances.
- `.env.local` is excluded from Git. Do not commit API keys.

## Useful commands

```bash
npm test
npm run lint
npm run build
```
