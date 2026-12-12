import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Gamepad2,
  Globe,
  ListChecks,
  Pause,
  Play,
  Plus,
  Trash2,
  ExternalLink,
} from 'lucide-react';
import { GeneratedProject, WorkspaceTask } from '../types/aya';

interface TaskWorkspaceProps {
  tasks: WorkspaceTask[];
  projects: GeneratedProject[];
  onQuickPrompt: (prompt: string) => void;
  onCreateTimer: (title: string, durationSeconds: number) => void;
  onToggleTaskStatus: (task: WorkspaceTask) => void;
  onDeleteTask: (taskId: string) => void;
  onOpenProject: (project: GeneratedProject) => void;
  onDeleteProject: (projectId: string) => void;
}

function formatRemaining(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const TaskWorkspace: React.FC<TaskWorkspaceProps> = ({
  tasks,
  projects,
  onQuickPrompt,
  onCreateTimer,
  onToggleTaskStatus,
  onDeleteTask,
  onOpenProject,
  onDeleteProject,
}) => {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [customMinutes, setCustomMinutes] = useState('5');
  const [customLabel, setCustomLabel] = useState('');

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 500);
    return () => clearInterval(id);
  }, []);

  const handleAddTimer = (e: React.FormEvent) => {
    e.preventDefault();
    const mins = Math.max(0.1, Math.min(1440, parseFloat(customMinutes) || 5));
    const secs = Math.round(mins * 60);
    onCreateTimer(customLabel.trim() || `${mins} min Timer`, secs);
    setCustomLabel('');
  };

  return (
    <div className="px-4 sm:px-6 py-4 space-y-6 border-b border-white/[0.08] bg-[#0E121B]">
      {/* Quick Action Launchers */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() =>
            onQuickPrompt(
              'Build a sleek interactive space-shooter or neon snake mini web-game with score tracking, keyboard + touch controls, and restart button.'
            )
          }
          className="flex items-start gap-3 p-3.5 rounded-xl bg-[#131722] border border-white/[0.08] hover:border-sky-400/50 text-left transition-colors cursor-pointer"
        >
          <div className="p-2 rounded-lg bg-sky-500/15 text-sky-400 shrink-0">
            <Gamepad2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white">Build Mini-Game</p>
            <p className="text-xs text-slate-400 mt-0.5">Playable arcade game with live preview</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            onQuickPrompt(
              'Generate a modern, responsive dark-mode portfolio & studio landing page with hero section, interactive project filter, and contact form.'
            )
          }
          className="flex items-start gap-3 p-3.5 rounded-xl bg-[#131722] border border-white/[0.08] hover:border-sky-400/50 text-left transition-colors cursor-pointer"
        >
          <div className="p-2 rounded-lg bg-indigo-500/15 text-indigo-400 shrink-0">
            <Globe className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white">Generate Website</p>
            <p className="text-xs text-slate-400 mt-0.5">Full HTML5 site ready to download</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onCreateTimer('Focus Sprint', 25 * 60)}
          className="flex items-start gap-3 p-3.5 rounded-xl bg-[#131722] border border-white/[0.08] hover:border-amber-400/50 text-left transition-colors cursor-pointer"
        >
          <div className="p-2 rounded-lg bg-amber-500/15 text-amber-400 shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white">25m Focus Timer</p>
            <p className="text-xs text-slate-400 mt-0.5">Start a timed work block with chime</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            onQuickPrompt(
              'Create a daily morning productivity automation checklist and suggest a 10-minute focus timer task.'
            )
          }
          className="flex items-start gap-3 p-3.5 rounded-xl bg-[#131722] border border-white/[0.08] hover:border-emerald-400/50 text-left transition-colors cursor-pointer"
        >
          <div className="p-2 rounded-lg bg-emerald-500/15 text-emerald-400 shrink-0">
            <ListChecks className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white">Automate Workflow</p>
            <p className="text-xs text-slate-400 mt-0.5">Plan tasks & routines with AYA</p>
          </div>
        </button>
      </div>

      {/* Timers & Workspace Tasks + Saved Builds */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Timers & Tasks */}
        <div className="bg-[#131722] border border-white/[0.08] rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white">Timers & Tasks</h3>
            <span className="text-xs text-slate-400 tabular-nums">{tasks.length} items</span>
          </div>

          <form onSubmit={handleAddTimer} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
              placeholder="Timer label..."
              className="flex-1 min-w-[120px] rounded-lg bg-[#0B0E14] border border-white/10 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400/60"
            />
            <div className="flex items-center gap-1 bg-[#0B0E14] border border-white/10 rounded-lg px-2 py-1.5">
              <input
                type="number"
                min={1}
                max={1440}
                value={customMinutes}
                onChange={(e) => setCustomMinutes(e.target.value)}
                aria-label="Minutes"
                className="w-12 bg-transparent text-xs text-white font-mono tabular-nums focus:outline-none text-right"
              />
              <span className="text-xs text-slate-400">min</span>
            </div>
            <button
              type="submit"
              className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Start</span>
            </button>
          </form>

          {tasks.length === 0 ? (
            <p className="text-xs text-slate-400 py-3 text-center">
              No active timers or tasks. Start one above or ask AYA in Task mode.
            </p>
          ) : (
            <ul className="space-y-2 max-h-48 overflow-y-auto pr-1">
              {tasks.map((task) => {
                const remainingSecs =
                  task.type === 'timer' && task.endTimeMs
                    ? Math.max(0, Math.ceil((task.endTimeMs - nowMs) / 1000))
                    : task.durationSeconds || 0;
                const isFinished = task.status === 'completed' || (task.type === 'timer' && task.status === 'active' && remainingSecs === 0);

                return (
                  <li
                    key={task.id}
                    className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-[#0B0E14] border border-white/[0.06]"
                  >
                    <div className="min-w-0">
                      <p
                        className={`text-xs font-medium truncate ${
                          isFinished ? 'line-through text-slate-500' : 'text-slate-100'
                        }`}
                      >
                        {task.title}
                      </p>
                      <p className="text-[11px] text-slate-400 capitalize">
                        {task.type} · {isFinished ? 'Completed' : task.status}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {task.type === 'timer' && (
                        <span
                          className={`text-xs font-mono tabular-nums px-2 py-1 rounded-md ${
                            isFinished
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {formatRemaining(remainingSecs)}
                        </span>
                      )}

                      {task.status !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => onToggleTaskStatus(task)}
                          title={task.status === 'active' ? 'Mark complete or pause' : 'Resume'}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          {task.type === 'timer' ? (
                            task.status === 'active' ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onDeleteTask(task.id)}
                        title="Delete task"
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Saved Websites & Mini-Games */}
        <div className="bg-[#131722] border border-white/[0.08] rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-white">Generated Projects</h3>
            <span className="text-xs text-slate-400 tabular-nums">{projects.length} saved</span>
          </div>

          {projects.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">
              Ask AYA to build a website or mini-game to preview and save it here.
            </p>
          ) : (
            <ul className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {projects.map((proj) => (
                <li
                  key={proj.id}
                  className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl bg-[#0B0E14] border border-white/[0.06]"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-100 truncate">{proj.title}</p>
                    <p className="text-[11px] text-slate-400 capitalize">{proj.category}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenProject(proj)}
                      className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 text-xs font-medium transition-colors cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteProject(proj.id)}
                      title="Delete project"
                      className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};
