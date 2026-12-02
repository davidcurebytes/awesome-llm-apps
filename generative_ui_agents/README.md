# 🖼️ Generative UI and Agentic Frontends

**Agents that render UI — not just text.**

Generative UI (Gen UI) apps let an LLM emit rich, interactive frontend components instead of (or in addition to) plain chat messages. The model decides *what to show*, the frontend renders real components, and the user can click, edit, and respond — closing the loop between reasoning and interface.

This section collects self-contained templates for building Gen UI apps across the common stacks:

- **AG-UI / CopilotKit** — streaming agent ↔ UI protocol for React apps
- **Vercel AI SDK** — `streamUI` / React Server Components generative UI
- **LangChain / LangGraph UI** — structured tool calls rendered as components
- **Custom tool-call → component renderers** — minimal DIY patterns in any framework

### Apps in this folder

| App | Idea |
| --- | --- |
| [generative-ui-starter-project](./generative-ui-starter-project/) | Chat-driven kanban with shared agent state |
| [ai-financial-coach-agent](./ai-financial-coach-agent/) | Budget / savings / debt as interactive cards |
| [ai-dashboard-canvas-agent](./ai-dashboard-canvas-agent/) | Chat → live chart canvas |
| [decision-queue](./decision-queue/) | Ranked inbox+calendar decisions with one-click drafts |
| [ai-mcp-app-builder](./ai-mcp-app-builder/) | Describe an MCP app, get a live sandbox |
| [mcp-apps-generative-ui-showcase](./mcp-apps-generative-ui-showcase/) | MCP apps that render interactive UI |
| [ai-shadcn-component-generator](./ai-shadcn-component-generator/) | Chat → shadcn components |
| [ai-deep-research-agent](./ai-deep-research-agent/) | Research tool calls as workspace cards |
| [ai-knowledge-explorer](./ai-knowledge-explorer/) | Knowledge graph explorer |
