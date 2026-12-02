"use client";

import { useEffect, useRef } from "react";
import { useAgent } from "@copilotkit/react-core/v2";
import { TodoList } from "./todo-list";
import { DEFAULT_AWESOME_LLMS_TODOS } from "@/lib/default-todos";

export function ExampleCanvas() {
  const { agent } = useAgent();
  const seeded = useRef(false);

  useEffect(() => {
    if (seeded.current || agent.isRunning) return;
    const current = agent.state?.todos;
    if (!current || current.length === 0) {
      seeded.current = true;
      agent.setState({ todos: DEFAULT_AWESOME_LLMS_TODOS });
    }
  }, [agent]);

  const todos = agent.state?.todos?.length
    ? agent.state.todos
    : DEFAULT_AWESOME_LLMS_TODOS;

  return (
    <div className="h-full overflow-y-auto bg-transparent">
      <div className="max-w-4xl mx-auto px-8 py-10 h-full">
        <header className="mb-8">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--allm-teal-deep)] dark:text-[var(--allm-teal)]">
            Shared agent board
          </p>
          <h1 className="brand-wordmark mt-2 text-3xl text-[var(--allm-ink)] dark:text-[var(--foreground)]">
            Awesome LLMs backlog
          </h1>
          <p className="brand-tagline mt-2 max-w-xl text-sm">
            Plan and ship AI agent apps with the agent — chat moves cards, you
            edit them live. Same state, both sides.
          </p>
        </header>
        <TodoList
          todos={todos}
          onUpdate={(updatedTodos) => agent.setState({ todos: updatedTodos })}
          isAgentRunning={agent.isRunning}
        />
      </div>
    </div>
  );
}
