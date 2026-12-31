import { Check, CheckCircle, Pencil, Trash2, X } from "lucide-react";
import { memo, useMemo, useState } from "react";
import { useConfirm } from "../../state/ConfirmProvider";
import { useTracker } from "../../state/TrackerStateProvider";
import type { DailyGoal } from "../../types";
import AddGoalForm from "../forms/AddGoalForm";
import { CollapsibleCard } from "../ui/CollapsibleCard";

const time = (iso?: string) => (iso ? new Date(iso).getTime() : 0);

/** Open goals first (oldest first), then completed goals (most recently completed first). */
function sortGoals(goals: DailyGoal[]) {
  return [...goals].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    return a.completed ? time(b.completedAt) - time(a.completedAt) : time(a.createdAt) - time(b.createdAt);
  });
}

export const DailyLogCard = memo(function DailyLogCard({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const { state, update } = useTracker();
  const confirm = useConfirm();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");

  const goals = state.dailyGoals;
  const sorted = useMemo(() => sortGoals(goals), [goals]);
  const doneCount = useMemo(() => goals.filter((g) => g.completed).length, [goals]);

  const addGoal = (text: string) =>
    update((s) => ({
      ...s,
      dailyGoals: [...s.dailyGoals, { id: `goal_${Date.now()}`, text, completed: false, createdAt: new Date().toISOString() }],
    }));

  const toggleGoal = (id: string) =>
    update((s) => ({
      ...s,
      dailyGoals: s.dailyGoals.map((g) =>
        g.id === id ? { ...g, completed: !g.completed, completedAt: !g.completed ? new Date().toISOString() : undefined } : g,
      ),
    }));

  const deleteGoal = (id: string) =>
    confirm("Delete Log Entry", "Are you sure you want to discard this log entry?", () =>
      update((s) => ({ ...s, dailyGoals: s.dailyGoals.filter((g) => g.id !== id) })),
    );

  const saveEdit = (id: string) => {
    const text = editingText.trim();
    setEditingId(null);
    if (!text) return deleteGoal(id);
    update((s) => ({ ...s, dailyGoals: s.dailyGoals.map((g) => (g.id === id ? { ...g, text } : g)) }));
  };

  return (
    <CollapsibleCard
      title="The Daily Log"
      icon={<CheckCircle className="w-4 h-4 text-[var(--accent)]" />}
      collapsed={collapsed}
      onToggle={onToggle}
      headerRight={
        <span className="text-base font-mono bg-[var(--border)] text-[var(--text-main)]/90 px-2 py-0.5 rounded-sm uppercase tracking-wider">
          {doneCount} / {goals.length} DONE
        </span>
      }
    >
      <div className="p-5 space-y-5">
        <AddGoalForm onAddGoal={addGoal} />
        <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
          {goals.length === 0 ? (
            <div className="text-center py-10 text-[var(--text-muted)] space-y-1">
              <p className="text-base font-mono uppercase">[NO OBJECTIVES RECORDED]</p>
              <p className="text-base">Add a custom log entry to begin.</p>
            </div>
          ) : (
            sorted.map((goal) => (
              <div
                key={goal.id}
                className={`flex items-center justify-between p-2.5 rounded-sm border transition ${
                  goal.completed ? "bg-[var(--bg-dark)]/40 border-[var(--border)]/30 opacity-50" : "bg-[var(--bg-card)] border-[var(--border)]"
                }`}
              >
                {editingId === goal.id ? (
                  <div className="flex items-center gap-2 flex-1 w-full">
                    <input
                      type="text"
                      aria-label="Edit log entry"
                      value={editingText}
                      onChange={(e) => setEditingText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") saveEdit(goal.id);
                        if (e.key === "Escape") setEditingId(null);
                      }}
                      autoFocus
                      className="flex-1 bg-[var(--bg-dark)] border border-[var(--border-hover)] rounded-sm px-2 py-1 text-[var(--text-main)] font-mono text-base focus:outline-none focus:border-[var(--accent)] w-full"
                    />
                    <button onClick={() => saveEdit(goal.id)} className="text-success p-1 transition cursor-pointer" aria-label="Save changes">
                      <Check className="w-4 h-4" />
                    </button>
                    <button onClick={() => setEditingId(null)} className="text-[var(--text-muted)]/80 hover:text-[var(--text-muted)] p-1 transition cursor-pointer" aria-label="Cancel editing">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <>
                    <button onClick={() => toggleGoal(goal.id)} className="flex items-center gap-3 text-left flex-1 cursor-pointer" aria-pressed={goal.completed}>
                      <div
                        className={`w-[18px] h-[18px] border-2 rounded-sm flex-shrink-0 flex items-center justify-center transition ${
                          goal.completed ? "bg-[var(--accent)] border-[var(--accent)] text-[var(--bg-dark)]" : "border-[var(--border-hover)] hover:border-[var(--accent)]"
                        }`}
                      >
                        {goal.completed && <span className="font-bold text-base">✓</span>}
                      </div>
                      <span className={`text-base font-medium font-mono ${goal.completed ? "line-through text-[var(--text-muted)]/80" : "text-[var(--text-main)]"} flex-1`}>
                        {goal.text}
                      </span>
                    </button>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => {
                          setEditingId(goal.id);
                          setEditingText(goal.text);
                        }}
                        className="text-[var(--text-muted)] hover:text-warning p-1 transition cursor-pointer"
                        aria-label="Edit log entry"
                        title="Edit log entry"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => deleteGoal(goal.id)}
                        className="text-[var(--text-muted)] hover:text-danger p-1 transition cursor-pointer"
                        aria-label="Discard log entry"
                        title="Discard log entry"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </CollapsibleCard>
  );
});
