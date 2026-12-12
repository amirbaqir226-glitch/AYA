import React from 'react';
import { Boxes, Cpu, Crosshair, Plane, Sparkles } from 'lucide-react';
import { GeneratedProject } from '../types/aya';

interface HardTasksWorkspaceProps {
  projects: GeneratedProject[];
  onLaunchHeavyBuild: (prompt: string) => void;
  onOpenProject: (project: GeneratedProject) => void;
}

const HEAVY_TEMPLATES = [
  {
    id: 'voxel-sandbox',
    title: '3D Voxel Sandbox World',
    subtitle: 'Three.js procedural terrain, block placing & breaking, day/night sky',
    icon: Boxes,
    accent: 'text-emerald-400 bg-emerald-500/15',
    prompt:
      'Build a complete playable 3D Voxel Sandbox World using Three.js (loaded from https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.min.js). Include procedural multi-height grass/stone/water terrain, WASD + mouse/touch camera controls, raycast block placement and removal with a hotbar of 4 block materials (Grass, Stone, Wood, Glow), dynamic directional shadows, and a crisp dark HUD.',
  },
  {
    id: 'battle-royale',
    title: 'Battle-Royale Survival Arena',
    subtitle: '2.5D isometric tactical shooter, shrinking storm, AI opponents, loot',
    icon: Crosshair,
    accent: 'text-rose-400 bg-rose-500/15',
    prompt:
      'Build a complete playable 2.5D Battle-Royale Arena survival shooter using HTML5 Canvas + Web Audio API. Include a shrinking storm ring, 12 intelligent AI bots that roam, loot, and fight each other, player movement + aiming + dash + weapon pickups (Rifle, Shotgun, Medkit), destructible crates, minimap, kill feed, alive counter, and touch controls.',
  },
  {
    id: 'flight-sim',
    title: '3D Flight & Terrain Simulator',
    subtitle: 'Three.js aircraft physics, procedural islands, chase camera & HUD',
    icon: Plane,
    accent: 'text-sky-400 bg-sky-500/15',
    prompt:
      'Build a complete playable 3D Flight Simulator using Three.js (https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.min.js). Include pitch/roll/yaw/throttle aerodynamics, procedural ocean + low-poly mountain islands + floating target rings to fly through, dynamic chase camera, artificial horizon HUD, airspeed/altitude telemetry, and keyboard + on-screen touch flight controls.',
  },
  {
    id: 'particle-architecture',
    title: 'Modular Physics & Logic Sandbox',
    subtitle: 'Multi-system interactive node & particle engine with live inspector',
    icon: Cpu,
    accent: 'text-amber-400 bg-amber-500/15',
    prompt:
      'Build an advanced interactive 2D Physics & Gravity Orbital Simulator using HTML5 Canvas with real-time Verlet/RK4 integration, spawnable planets/emitters/black holes, velocity slingshot dragging, collision merging, trail rendering, time-scale slider, and live energy/body telemetry.',
  },
];

export const HardTasksWorkspace: React.FC<HardTasksWorkspaceProps> = ({
  projects,
  onLaunchHeavyBuild,
  onOpenProject,
}) => {
  return (
    <div className="px-4 sm:px-6 py-4 space-y-5 border-b border-white/[0.08] bg-[#0D111A]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-white flex items-center gap-2">
            <span>المهام الصعبة</span>
            <span className="text-slate-400 font-normal">· Heavy Architecture & 3D Simulators</span>
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Deep reasoning mode for modular Three.js worlds, 2.5D/3D shooters, physics engines, and complex apps.
          </p>
        </div>
        <span className="text-xs text-sky-300 font-medium flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5" />
          <span>High-Depth Reasoning Active</span>
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {HEAVY_TEMPLATES.map((tpl) => {
          const Icon = tpl.icon;
          return (
            <button
              key={tpl.id}
              type="button"
              onClick={() => onLaunchHeavyBuild(tpl.prompt)}
              className="flex items-start gap-3 p-3.5 rounded-xl bg-[#131722] border border-white/[0.08] hover:border-sky-400/50 text-left transition-colors cursor-pointer"
            >
              <div className={`p-2 rounded-lg shrink-0 ${tpl.accent}`}>
                <Icon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">{tpl.title}</p>
                <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">{tpl.subtitle}</p>
              </div>
            </button>
          );
        })}
      </div>

      {projects.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <span className="text-xs text-slate-500 shrink-0">Recent Builds:</span>
          {projects.slice(0, 5).map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onOpenProject(p)}
              className="px-3 py-1.5 rounded-lg bg-[#131722] border border-white/10 hover:border-sky-400/50 text-xs text-slate-200 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              {p.title}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
