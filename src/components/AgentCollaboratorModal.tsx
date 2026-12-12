import React, { useState } from 'react';
import { Bot, UserPlus, X } from 'lucide-react';
import { SPECIALIST_AGENTS, SpecialistAgent } from '../types/aya';

interface AgentCollaboratorModalProps {
  open: boolean;
  activeAgent: SpecialistAgent | null;
  onSelectAgent: (agent: SpecialistAgent | null) => void;
  onClose: () => void;
}

export const AgentCollaboratorModal: React.FC<AgentCollaboratorModalProps> = ({
  open,
  activeAgent,
  onSelectAgent,
  onClose,
}) => {
  const [customName, setCustomName] = useState('');
  const [customSpecialty, setCustomSpecialty] = useState('');

  if (!open) return null;

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customName.trim() || !customSpecialty.trim()) return;
    onSelectAgent({
      id: `custom-${Date.now()}`,
      name: customName.trim().slice(0, 40),
      specialty: customSpecialty.trim().slice(0, 80),
      persona: `Specialized AI collaborator acting as ${customSpecialty.trim()}. Provide crisp, expert co-pilot insights alongside AYA.`,
      accentHex: '#38BDF8',
    });
    setCustomName('');
    setCustomSpecialty('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Add Second AI Agent"
    >
      <div className="w-full max-w-lg bg-[#131722] border border-white/10 rounded-2xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/[0.08]">
          <div>
            <h2 className="text-base font-semibold text-white">Add Collaborating AI Agent</h2>
            <p className="text-xs text-slate-400">
              Summon a second specialist AI to collaborate with AYA in this chat.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close agent modal"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
          <div className="grid grid-cols-1 gap-2.5">
            {SPECIALIST_AGENTS.map((agent) => {
              const isSelected = activeAgent?.id === agent.id;
              return (
                <button
                  key={agent.id}
                  type="button"
                  onClick={() => {
                    onSelectAgent(isSelected ? null : agent);
                    onClose();
                  }}
                  className={`flex items-start gap-3 p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-sky-500/15 border-sky-400/60'
                      : 'bg-[#0B0E14] border-white/10 hover:border-white/25'
                  }`}
                >
                  <div
                    className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
                    style={{ backgroundColor: `${agent.accentHex}22`, color: agent.accentHex }}
                  >
                    <Bot className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-white">{agent.name}</p>
                      <span className="text-xs text-slate-400">{agent.specialty}</span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">{agent.persona}</p>
                  </div>
                </button>
              );
            })}
          </div>

          <form
            onSubmit={handleAddCustom}
            className="bg-[#0B0E14] border border-white/10 rounded-xl p-4 space-y-3"
          >
            <p className="text-xs font-semibold text-slate-200">Or Create a Custom Specialist</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Agent name (e.g. Tariq)"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                className="rounded-lg bg-[#131722] border border-white/10 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400/60"
              />
              <input
                type="text"
                placeholder="Specialty (e.g. Math Tutor)"
                value={customSpecialty}
                onChange={(e) => setCustomSpecialty(e.target.value)}
                className="rounded-lg bg-[#131722] border border-white/10 px-3 py-2 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400/60"
              />
            </div>
            <button
              type="submit"
              className="flex items-center justify-center gap-1.5 w-full py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-medium text-white transition-colors cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Summon Custom Agent</span>
            </button>
          </form>

          {activeAgent && (
            <button
              type="button"
              onClick={() => {
                onSelectAgent(null);
                onClose();
              }}
              className="w-full py-2.5 rounded-xl border border-rose-500/30 text-rose-300 hover:bg-rose-500/10 text-xs font-medium transition-colors cursor-pointer"
            >
              Dismiss {activeAgent.name} from This Chat
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
