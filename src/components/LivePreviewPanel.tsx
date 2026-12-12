import React, { useState } from 'react';
import { Code2, Download, Eye, RefreshCw, Save, X, Check } from 'lucide-react';
import { GeneratedProject } from '../types/aya';

interface LivePreviewPanelProps {
  project: {
    id?: string;
    title: string;
    category: 'website' | 'game' | 'tool';
    html: string;
    prompt: string;
  } | null;
  canSaveToCloud: boolean;
  onSaveProject?: (project: Omit<GeneratedProject, 'updatedAtMs'>) => Promise<void>;
  onClose: () => void;
}

export const LivePreviewPanel: React.FC<LivePreviewPanelProps> = ({
  project,
  canSaveToCloud,
  onSaveProject,
  onClose,
}) => {
  const [tab, setTab] = useState<'preview' | 'code'>('preview');
  const [refreshKey, setRefreshKey] = useState(0);
  const [savedFeedback, setSavedFeedback] = useState(false);

  if (!project) return null;

  const handleDownload = () => {
    const safeName =
      project.title
        .toLowerCase()
        .replace(/[^a-z0-9\u0600-\u06FF]+/gi, '-')
        .replace(/^-+|-+$/g, '') || 'aya-project';
    const blob = new Blob([project.html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleSave = async () => {
    if (!onSaveProject) return;
    await onSaveProject({
      id: project.id || `proj_${Date.now()}`,
      title: project.title,
      category: project.category,
      html: project.html,
      prompt: project.prompt,
    });
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 2000);
  };

  return (
    <aside className="flex flex-col h-full bg-[#0F131D] border-l border-white/[0.08]">
      {/* Toolbar */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/[0.08] bg-[#131722]">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-white truncate">{project.title}</h3>
          <p className="text-xs text-slate-400 capitalize">
            {project.category} · Interactive Preview
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center p-0.5 bg-[#0B0E14] border border-white/10 rounded-lg">
            <button
              type="button"
              onClick={() => setTab('preview')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                tab === 'preview' ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('code')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                tab === 'code' ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>Code</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setRefreshKey((k) => k + 1)}
            title="Reload preview"
            aria-label="Reload preview"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
          </button>

          {canSaveToCloud && onSaveProject && (
            <button
              type="button"
              onClick={handleSave}
              title="Save project to your account"
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 border border-white/10 transition-colors cursor-pointer whitespace-nowrap"
            >
              {savedFeedback ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Save className="w-3.5 h-3.5" />}
              <span>{savedFeedback ? 'Saved' : 'Save'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleDownload}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-slate-950 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/[0.06] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 min-h-0 relative bg-[#0B0E14]">
        {tab === 'preview' ? (
          <iframe
            key={refreshKey}
            title={project.title}
            srcDoc={project.html}
            sandbox="allow-scripts allow-modals allow-forms"
            className="w-full h-full border-0 bg-white"
          />
        ) : (
          <pre className="w-full h-full overflow-auto p-4 text-xs text-slate-300 font-mono leading-relaxed whitespace-pre-wrap break-words">
            <code>{project.html}</code>
          </pre>
        )}
      </div>
    </aside>
  );
};
