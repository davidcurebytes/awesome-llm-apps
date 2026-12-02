export type StarterTodo = {
  id: string;
  title: string;
  description: string;
  emoji: string;
  status: "pending" | "completed";
};

/** Seed board for the Awesome LLMs GenUI shell when agent state is empty. */
export const DEFAULT_AWESOME_LLMS_TODOS: StarterTodo[] = [
  {
    id: "allm-seed-brand-shell",
    title: "Brand the GenUI shell",
    description:
      "Confirm Awesome LLMs wordmark, titles, and first-viewport identity land cleanly.",
    emoji: "✨",
    status: "completed",
  },
  {
    id: "allm-seed-run-local",
    title: "Run the starter locally",
    description:
      "Install npm + uv deps, set OPENAI_API_KEY in .env, then npm run dev.",
    emoji: "🚀",
    status: "pending",
  },
  {
    id: "allm-seed-hn-briefing",
    title: "Wire Always-on HN Briefing next",
    description:
      "After GenUI is solid, bring in always_on_agents/always_on_hn_briefing_agent as a digest lane.",
    emoji: "📰",
    status: "pending",
  },
  {
    id: "allm-seed-typed-rag",
    title: "Add Typed Agentic RAG",
    description:
      "Ground chat in project docs via rag_tutorials/agentic_typed_rag_pydanticai.",
    emoji: "📚",
    status: "pending",
  },
];
