/**
 * Suggestion pills shown in the chat UI. Each suggestion triggers a specific
 * demo feature when clicked.
 *
 * Ordered from most constrained (fixed UI) to most open (freeform UI).
 *
 * Showcase mode (showcase.json) controls which pills are visually highlighted.
 * Highlight styling: globals.css (.a2ui-highlight, .opengenui-highlight)
 * A2UI agent tools: agent/src/a2ui_fixed_schema.py, a2ui_dynamic_schema.py
 * A2UI catalog: src/app/declarative-generative-ui/
 */
import { useConfigureSuggestions } from "@copilotkit/react-core/v2";
import showcaseConfig from "../../showcase.json";

const showcase = showcaseConfig.showcase;

export const useExampleSuggestions = () => {
  useConfigureSuggestions({
    suggestions: [
      {
        title: "Awesome LLMs backlog (Shared State)",
        message:
          "Enable app mode and add three todos for Awesome LLMs: brand the GenUI shell, wire the Always-on HN Briefing, and connect Typed Agentic RAG.",
      },
      {
        title: "Agent stack chart (Controlled Generative UI)",
        message:
          "Show me a pie chart of our Awesome LLMs template mix by category (starters, RAG, MCP, generative UI, always-on). Use the query_data tool to fetch the data first, then render it with the pieChart component.",
      },
      {
        title: "Weekly ship bar chart",
        message:
          "Show me a bar chart of weekly tasks shipped for the Awesome LLMs project. Use the query_data tool to fetch the data first, then render it with the barChart component.",
      },
      {
        title: "Schedule build review (HITL)",
        message:
          "I'd like to schedule a 30-minute Awesome LLMs build review. Please use the scheduleTime tool to let me pick a time.",
      },
      {
        title: "Search Flights (A2UI Fixed Schema)",
        message: "Find flights from SFO to JFK for next Tuesday.",
        className: showcase === "a2ui" ? "a2ui-highlight" : undefined,
      },
      {
        title: "LLM apps dashboard (A2UI Dynamic)",
        message:
          "First use the query_data tool to fetch the financial sales data, then using A2UI, show me an Awesome LLMs dashboard with total templates curated, active agent builds, and conversion rate metrics. Include a pie chart of revenue by category and a bar chart of monthly sales.",
        className: showcase === "a2ui" ? "a2ui-highlight" : undefined,
      },
      {
        title: "Agent architecture diagram (MCP App)",
        message:
          "Use Excalidraw to create a simple architecture diagram for Awesome LLMs: GenUI shell connected to an always-on HN briefing agent and a typed RAG knowledge core.",
      },
      {
        title: "Calculator App (Open Generative UI)",
        message:
          "Using the generateSandboxedUi tool, build a modern calculator with standard buttons plus labeled metric shortcut buttons that insert their values into the display when clicked. Use sample company data.",
        className: showcase === "opengenui" ? "opengenui-highlight" : undefined,
      },
      {
        title: "Toggle Theme (Frontend Tools)",
        message: "Toggle the app theme using the toggleTheme tool.",
      },
    ],
    available: "always",
  });
};
