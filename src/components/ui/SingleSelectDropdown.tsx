import React, { useState, useEffect, useRef } from "react";
import { ChevronDown, Check } from "lucide-react";

const SingleSelectDropdown = ({
  label,
  options,
  selectedValue,
  onChange,
  isOpen,
  onToggle,
}: {
  label: string;
  options: { value: string; label: string }[];
  selectedValue: string;
  onChange: (value: string) => void;
  isOpen: boolean;
  onToggle: () => void;
}) => {
  const selectedOpt = options.find((opt) => opt.value === selectedValue);

  return (
    <div className="relative inline-block text-left w-full">
      <button
        type="button"
        onClick={onToggle}
        className="w-full h-[42px] box-border bg-[var(--bg-app)] border border-[var(--border)] hover:border-[var(--border-hover)] focus:outline-none rounded-sm px-3 py-2 text-base text-[var(--text-main)]/90 font-mono flex items-center justify-between gap-2 transition cursor-pointer"
      >
        <span className="truncate">
          {selectedOpt ? (label === "Sort By..." ? `Sort: ${selectedOpt.label}` : `${label}: ${selectedOpt.label}`) : label}
        </span>
        <ChevronDown className={`w-3.5 h-3.5 text-[var(--text-muted)]/80 shrink-0 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`} />
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40 cursor-pointer" onClick={onToggle}></div>
          <div className="absolute left-0 mt-1.5 w-max min-w-full rounded-sm bg-[var(--bg-app)] border border-[var(--border)] shadow-xl z-50 py-1 font-mono text-base max-h-72 overflow-y-auto">
            <div className="px-2.5 py-1.5 border-b border-[var(--border)] flex justify-between items-center bg-[var(--bg-card)]">
              <span className="font-bold text-base text-[var(--text-muted)] uppercase tracking-wider">{label}</span>
            </div>
            <div className="p-1 space-y-0.5">
              {options.map((opt) => {
                const isSelected = opt.value === selectedValue;
                return (
                  <button
                    key={opt.value}
                    onClick={() => {
                      onChange(opt.value);
                      onToggle();
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-sm flex items-center gap-2.5 transition cursor-pointer ${
                      isSelected
                        ? "bg-[var(--bg-card)] text-[var(--accent)] font-bold"
                        : "text-[var(--text-main)]/90 hover:bg-[var(--bg-card)]"
                    }`}
                  >
                    <div className={`w-3.5 h-3.5 border rounded-sm flex items-center justify-center shrink-0 ${
                      isSelected ? "border-[var(--accent)] bg-[var(--accent)]/20" : "border-[var(--border-hover)]"
                    }`}>
                      {isSelected && <Check className="w-2.5 h-2.5 text-[var(--accent)]" />}
                    </div>
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
export default SingleSelectDropdown;
