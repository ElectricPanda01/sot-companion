import React, { useState } from "react";
import { Plus } from "lucide-react";
export interface AddGoalFormProps {
  onAddGoal: (text: string) => void;
}

function AddGoalForm({ onAddGoal }: AddGoalFormProps) {
  const [text, setText] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onAddGoal(text.trim());
    setText("");
  };

  return (
    <form onSubmit={handleSubmit} className="flex gap-2">
      <input
        type="text"
        placeholder="Enter voyage objective..."
        value={text}
        onChange={(e) => setText(e.target.value)}
        className="flex-1 bg-[var(--bg-dark)] border border-[var(--border)] rounded-sm px-3 py-1.5 text-base text-[var(--text-main)] placeholder-slate-600 focus:outline-none focus:border-[var(--accent)] transition font-mono"
      />
      <button
        type="submit"
        className="bg-[var(--bg-card)] hover:bg-[var(--bg-app)] border border-[var(--border)] hover:border-[var(--border-hover)] text-[var(--accent)] px-3.5 rounded-sm text-base font-bold transition font-mono cursor-pointer"
      >
        + ADD
      </button>
    </form>
  );
}
export default AddGoalForm;
