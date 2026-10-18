import React, { useState } from "react";
import { ChevronDown, Check } from "lucide-react";

const MultiSelectDropdown = ({
  label,
  options,
  selectedValues,
  onChange,
  isOpen,
  onToggle,
  hideClearAll,
  hideAllOption,
}: {
  label: string;
  options: { value: string; label: string; completed?: boolean; subOptions?: { value: string; label: string; completed?: boolean; unselectableParent?: boolean; subOptions?: { value: string; label: string; completed?: boolean }[] }[]; unselectableParent?: boolean }[];
  selectedValues: string[];
  onChange: (values: string[]) => void;
  isOpen: boolean;
  onToggle: () => void;
  hideClearAll?: boolean;
  hideAllOption?: boolean;
}) => {
  const [expandedOptions, setExpandedOptions] = useState<string[]>([]);

  const handleToggleExpand = (val: string) => {
    if (expandedOptions.includes(val)) {
      setExpandedOptions(expandedOptions.filter(v => v !== val));
    } else {
      setExpandedOptions([...expandedOptions, val]);
    }
  };

  const handleToggleOption = (val: string) => {
    if (selectedValues.includes(val)) {
      onChange(selectedValues.filter((v) => v !== val));
    } else {
      onChange([...selectedValues, val]);
    }
  };

  const handleSelectAll = () => {
    onChange([]);
  };

  return (
    <div className="relative inline-block text-left w-full">
      <button
        type="button"
        onClick={onToggle}
        className="w-full h-[42px] box-border bg-[var(--bg-app)] border border-[var(--border)] hover:border-[var(--border-hover)] focus:outline-none rounded-sm px-3 py-2 text-base text-[var(--text-main)]/90 font-mono flex items-center justify-between gap-2 transition cursor-pointer"
      >
        <span className="truncate">
          {selectedValues.length === 0
            ? label === "Category Filters" ? "All Categories" : label === "Type Filters" ? "All Types" : label === "Status Filters" ? "All Statuses" : label
            : `${label.replace(" Filters", "")} (${selectedValues.length})`}
        </span>
        <ChevronDown className={`w-3.5 h-3.5 text-[var(--text-muted)]/80 shrink-0 transition-transform duration-200 ${isOpen ? "rotate-180" : ""}`} />
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40 cursor-pointer" onClick={onToggle}></div>
          <div className="absolute left-0 mt-1.5 w-max min-w-full rounded-sm bg-[var(--bg-app)] border border-[var(--border)] shadow-xl z-50 py-1 font-mono text-base max-h-72 overflow-y-auto">
            <div className="px-2.5 py-1.5 border-b border-[var(--border)] flex justify-between items-center bg-[var(--bg-card)]">
              <span className="font-bold text-base text-[var(--text-muted)] uppercase tracking-wider">{label}</span>
              {selectedValues.length > 0 && !hideClearAll && (
                <button
                  onClick={handleSelectAll}
                  className="text-base text-[var(--accent)] hover:underline font-bold cursor-pointer"
                >
                  Clear All
                </button>
              )}
            </div>
            
            <div className="p-1 space-y-0.5">
              {!hideAllOption && (
                <button
                  onClick={handleSelectAll}
                  className={`w-full text-left px-2.5 py-1.5 rounded-sm flex items-center gap-2.5 transition cursor-pointer ${
                    selectedValues.length === 0
                      ? "bg-[var(--bg-card)] text-[var(--accent)] font-bold"
                      : "text-[var(--text-main)]/90 hover:bg-[var(--bg-card)]"
                  }`}
                >
                  <div className={`w-3.5 h-3.5 border rounded-sm flex items-center justify-center shrink-0 ${
                    selectedValues.length === 0 ? "border-[var(--accent)] bg-[var(--accent)]/20" : "border-[var(--border-hover)]"
                  }`}>
                    {selectedValues.length === 0 && <Check className="w-2.5 h-2.5 text-[var(--accent)]" />}
                  </div>
                  <span>{label === "Category Filters" ? "All Categories" : label === "Type Filters" ? "All Types" : label === "Status Filters" ? "All Statuses" : `All ${label}`}</span>
                </button>
              )}
              
              {options.map((opt) => {
                const isSelected = selectedValues.includes(opt.value);
                const hasSubOptions = opt.subOptions && opt.subOptions.length > 0;
                const isExpanded = expandedOptions.includes(opt.value);
                
                return (
                  <div key={opt.value} className="flex flex-col">
                    <div className="flex items-center w-full">
                      <button
                        onClick={() => {
                          if (opt.unselectableParent) {
                            handleToggleExpand(opt.value);
                          } else {
                            handleToggleOption(opt.value);
                          }
                        }}
                        className={`flex-1 text-left px-2.5 py-1.5 rounded-sm flex items-center gap-2.5 transition cursor-pointer ${
                          (!opt.unselectableParent && isSelected) || (hasSubOptions && opt.subOptions?.some(sub => selectedValues.includes(sub.value)))
                            ? "bg-[var(--bg-card)] text-[var(--accent)] font-bold"
                            : "text-[var(--text-main)]/90 hover:bg-[var(--bg-card)]"
                        } ${opt.completed ? "opacity-50 line-through" : ""}`}
                      >
                        {!opt.unselectableParent && (
                          <div className={`w-3.5 h-3.5 border rounded-sm flex items-center justify-center shrink-0 ${
                            isSelected ? "border-[var(--accent)] bg-[var(--accent)]/20" : "border-[var(--border-hover)]"
                          }`}>
                            {isSelected && <Check className="w-2.5 h-2.5 text-[var(--accent)]" />}
                          </div>
                        )}
                        <span className={opt.unselectableParent ? "font-bold text-[var(--text-muted)] uppercase tracking-wider text-xs" : ""}>{opt.label}</span>
                      </button>
                      
                      {hasSubOptions && (
                        <button
                          onClick={(e) => { e.stopPropagation(); handleToggleExpand(opt.value); }}
                          className="px-2 py-1.5 text-[var(--text-muted)] hover:text-[var(--text-main)] transition cursor-pointer"
                        >
                          <ChevronDown className={`w-5 h-5 transition-transform duration-200 ${isExpanded ? "rotate-180" : ""}`} />
                        </button>
                      )}
                    </div>
                    
                    {hasSubOptions && isExpanded && (
                      <div className="flex flex-col pl-4 pr-1 py-1 space-y-0.5 border-l-2 border-[var(--border)] ml-4 mt-1 mb-1">
                        {opt.subOptions?.map((sub) => {
                           const isSubSelected = selectedValues.includes(sub.value);
                           
                           if (sub.unselectableParent) {
                             return (
                               <div key={sub.value} className="flex flex-col mt-2 first:mt-0">
                                 <div className={`px-2 py-1 text-xs font-bold uppercase tracking-wider ${sub.completed ? "text-[var(--text-muted)]/50 line-through" : "text-[var(--text-muted)]"}`}>{sub.label}</div>
                                 {sub.subOptions && sub.subOptions.length > 0 && (
                                   <div className="flex flex-col space-y-0.5 mt-0.5">
                                     {sub.subOptions.map((subSub) => {
                                       const isSubSubSelected = selectedValues.includes(subSub.value);
                                       return (
                                         <button
                                           key={subSub.value}
                                           onClick={() => handleToggleOption(subSub.value)}
                                           className={`w-full text-left px-2.5 py-1.5 rounded-sm flex items-center gap-2.5 transition cursor-pointer ${
                                             isSubSubSelected
                                               ? "bg-[var(--bg-card)] text-[var(--accent)] font-bold"
                                               : "text-[var(--text-main)]/90 hover:bg-[var(--bg-card)]"
                                           } ${subSub.completed ? "opacity-50 line-through" : ""}`}
                                         >
                                           <div className={`w-3.5 h-3.5 border rounded-sm flex items-center justify-center shrink-0 ${
                                             isSubSubSelected ? "border-[var(--accent)] bg-[var(--accent)]/20" : "border-[var(--border-hover)]"
                                           }`}>
                                             {isSubSubSelected && <Check className="w-2.5 h-2.5 text-[var(--accent)]" />}
                                           </div>
                                           <span className="text-sm">{subSub.label}</span>
                                         </button>
                                       );
                                     })}
                                   </div>
                                 )}
                               </div>
                             );
                           }

                           return (
                             <button
                               key={sub.value}
                               onClick={() => handleToggleOption(sub.value)}
                               className={`w-full text-left px-2.5 py-1.5 rounded-sm flex items-center gap-2.5 transition cursor-pointer ${
                                 isSubSelected
                                   ? "bg-[var(--bg-card)] text-[var(--accent)] font-bold"
                                   : "text-[var(--text-main)]/90 hover:bg-[var(--bg-card)]"
                               } ${sub.completed ? "opacity-50 line-through" : ""}`}
                             >
                               <div className={`w-3.5 h-3.5 border rounded-sm flex items-center justify-center shrink-0 ${
                                 isSubSelected ? "border-[var(--accent)] bg-[var(--accent)]/20" : "border-[var(--border-hover)]"
                               }`}>
                                 {isSubSelected && <Check className="w-2.5 h-2.5 text-[var(--accent)]" />}
                               </div>
                               <span className="text-sm">{sub.label}</span>
                             </button>
                           );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default MultiSelectDropdown;
