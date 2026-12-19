/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import type React from 'react';
import { useRef, useState } from 'react';
import {
  FlaskConical,
  Trophy,
  Plus,
  Trash2,
  Database,
  Upload,
  X,
  AlertCircle,
  Download,
  FileCode2,
  Check,
  BarChart3,
  Pencil,
  AlertTriangle,
  ArrowLeftRight,
} from 'lucide-react';
import { TapRippleButton } from '../InteractivePrimitives';
import { showToast } from '../Toast';
import type { ResearchExperiment, ResearchWorkspace } from '../../types/research';
import {
  analyzeDatasetText,
  appendActivity,
  buildExperimentsCsv,
  buildExperimentsLatexTable,
  computeExperimentDelta,
  getBestExperimentId,
  makeResearchId,
  type DatasetPreviewResult,
} from '../../utils/researchUtils';
import { triggerDownloadText } from '../../services/researchHubService';

interface ResearchExperimentsTabProps {
  workspace: ResearchWorkspace;
  onUpdateWorkspace: (next: ResearchWorkspace, autoSyncDrive?: boolean) => void;
}

const MAX_DATASET_BYTES = 5 * 1024 * 1024; // 5 MB client-side explorer cap
type ChartMetric = 'accuracy' | 'precision' | 'recall' | 'f1Score' | 'loss';

const CHART_METRIC_META: Record<ChartMetric, string> = {
  accuracy: 'Accuracy',
  precision: 'Precision',
  recall: 'Recall',
  f1Score: 'F1-Score',
  loss: 'Loss',
};

function parseOptionalMetric(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const num = Number(trimmed);
  if (!Number.isFinite(num)) return undefined;
  return Number(Math.max(0, Math.min(100, num)).toFixed(2));
}

function parseOptionalFloat(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const num = Number(trimmed);
  if (!Number.isFinite(num)) return undefined;
  return Number(Math.max(0, num).toFixed(4));
}

export function ResearchExperimentsTab({
  workspace,
  onUpdateWorkspace,
}: ResearchExperimentsTabProps) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [editingExpId, setEditingExpId] = useState<string | null>(null);
  const [chartMetric, setChartMetric] = useState<ChartMetric>('f1Score');
  const [copiedLatex, setCopiedLatex] = useState(false);
  const [compareAId, setCompareAId] = useState<string>('');
  const [compareBId, setCompareBId] = useState<string>('');
  const [form, setForm] = useState({
    name: '',
    dataset: '',
    accuracy: '',
    precision: '',
    recall: '',
    f1Score: '',
    loss: '',
    notes: '',
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [datasetFileName, setDatasetFileName] = useState<string | null>(null);
  const [datasetPreview, setDatasetPreview] = useState<DatasetPreviewResult | null>(null);
  const [datasetError, setDatasetError] = useState<string | null>(null);

  const bestId = getBestExperimentId(workspace.experiments);

  const startEditExp = (exp: ResearchExperiment) => {
    setEditingExpId(exp.id);
    setForm({
      name: exp.name,
      dataset: exp.dataset || '',
      accuracy: typeof exp.accuracy === 'number' ? String(exp.accuracy) : '',
      precision: typeof exp.precision === 'number' ? String(exp.precision) : '',
      recall: typeof exp.recall === 'number' ? String(exp.recall) : '',
      f1Score: typeof exp.f1Score === 'number' ? String(exp.f1Score) : '',
      loss: typeof exp.loss === 'number' ? String(exp.loss) : '',
      notes: exp.notes || '',
    });
    setShowAddForm(true);
  };

  const handleAddExperiment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      showToast('Enter a model or experiment name', 'error');
      return;
    }

    if (editingExpId) {
      onUpdateWorkspace(
        {
          ...workspace,
          experiments: workspace.experiments.map((item) =>
            item.id === editingExpId
              ? {
                  ...item,
                  name: form.name.trim(),
                  dataset: form.dataset.trim() || 'Primary Dataset',
                  accuracy: parseOptionalMetric(form.accuracy),
                  precision: parseOptionalMetric(form.precision),
                  recall: parseOptionalMetric(form.recall),
                  f1Score: parseOptionalMetric(form.f1Score),
                  loss: parseOptionalFloat(form.loss),
                  notes: form.notes.trim(),
                }
              : item
          ),
          activity: appendActivity(workspace, 'Experiment updated', form.name.trim()),
          updatedAt: Date.now(),
        },
        true
      );
      showToast('Experiment updated!', 'success');
    } else {
      const exp: ResearchExperiment = {
        id: makeResearchId('exp'),
        name: form.name.trim(),
        dataset: form.dataset.trim() || 'Primary Dataset',
        accuracy: parseOptionalMetric(form.accuracy),
        precision: parseOptionalMetric(form.precision),
        recall: parseOptionalMetric(form.recall),
        f1Score: parseOptionalMetric(form.f1Score),
        loss: parseOptionalFloat(form.loss),
        notes: form.notes.trim(),
        createdAt: Date.now(),
      };

      onUpdateWorkspace(
        {
          ...workspace,
          experiments: [exp, ...workspace.experiments],
          activity: appendActivity(workspace, 'Experiment logged', exp.name),
          updatedAt: Date.now(),
        },
        true
      );
      showToast('Experiment logged!', 'success');
    }

    setForm({
      name: '',
      dataset: '',
      accuracy: '',
      precision: '',
      recall: '',
      f1Score: '',
      loss: '',
      notes: '',
    });
    setEditingExpId(null);
    setShowAddForm(false);
  };

  const handleDeleteExperiment = (exp: ResearchExperiment) => {
    if (editingExpId === exp.id) {
      setEditingExpId(null);
      setForm({
        name: '',
        dataset: '',
        accuracy: '',
        precision: '',
        recall: '',
        f1Score: '',
        loss: '',
        notes: '',
      });
      setShowAddForm(false);
    }
    onUpdateWorkspace(
      {
        ...workspace,
        experiments: workspace.experiments.filter((item) => item.id !== exp.id),
        activity: appendActivity(workspace, 'Experiment removed', exp.name),
        updatedAt: Date.now(),
      },
      true
    );
  };

  const handleExportCsv = () => {
    if (workspace.experiments.length === 0) return;
    const csv = buildExperimentsCsv(workspace.experiments);
    const safeName = workspace.title.replace(/[^a-z0-9]+/gi, '_').slice(0, 32) || 'experiments';
    triggerDownloadText(`${safeName}_experiments.csv`, csv, 'text/csv');
    showToast('Experiments CSV downloaded!', 'success');
  };

  const handleCopyLatex = async () => {
    if (workspace.experiments.length === 0) return;
    try {
      await navigator.clipboard.writeText(buildExperimentsLatexTable(workspace.experiments));
      setCopiedLatex(true);
      setTimeout(() => setCopiedLatex(false), 1600);
      showToast('LaTeX table copied! Paste into Overleaf.', 'success');
    } catch {
      showToast('Could not copy LaTeX table', 'error');
    }
  };

  const handleInspectDataset = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setDatasetError(null);
    if (file.size > MAX_DATASET_BYTES) {
      setDatasetError('File exceeds 5 MB preview limit. Upload large datasets to Drive Folder 03.');
      setDatasetPreview(null);
      setDatasetFileName(null);
      return;
    }

    try {
      const text = await file.text();
      const result = analyzeDatasetText(text, file.name);
      setDatasetFileName(file.name);
      setDatasetPreview(result);
      showToast(`Analyzed ${result.rowCount} rows & ${result.colCount} columns`, 'success');
    } catch (err: any) {
      setDatasetError(err?.message || 'Could not parse dataset. Use a valid CSV or JSON file.');
      setDatasetPreview(null);
      setDatasetFileName(null);
    }
  };

  const chartItems = workspace.experiments.filter(
    (exp) => typeof exp[chartMetric] === 'number' && Number.isFinite(exp[chartMetric])
  );

  return (
    <div className="space-y-4">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-[14.5px] font-extrabold text-[#0F172A] dark:text-white">
            Model Performance Tracker
          </h3>
          <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
            Best model auto-highlights by F1-score (or Accuracy)
          </p>
        </div>
        <TapRippleButton
          onClick={() => {
            if (showAddForm && !editingExpId) {
              setShowAddForm(false);
            } else {
              setEditingExpId(null);
              setForm({
                name: '',
                dataset: '',
                accuracy: '',
                precision: '',
                recall: '',
                f1Score: '',
                loss: '',
                notes: '',
              });
              setShowAddForm(true);
            }
          }}
          className="h-9 px-3 rounded-[11px] gradient-btn text-[11.5px] font-extrabold inline-flex items-center gap-1 shrink-0"
        >
          <Plus size={14} />
          Experiment
        </TapRippleButton>
      </div>

      {/* Export Toolbar */}
      {workspace.experiments.length > 0 && (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="h-8 px-2.5 rounded-[10px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 border border-[#D4E4FC] dark:border-[#3B82F6]/35 text-[#1A64F0] dark:text-[#93C5FD] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
          >
            <Download size={12} />
            Export .csv
          </button>
          <button
            type="button"
            onClick={handleCopyLatex}
            className="h-8 px-2.5 rounded-[10px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 border border-[#D4E4FC] dark:border-[#3B82F6]/35 text-[#1A64F0] dark:text-[#93C5FD] text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
          >
            {copiedLatex ? <Check size={12} /> : <FileCode2 size={12} />}
            {copiedLatex ? 'Copied!' : 'Copy LaTeX'}
          </button>
        </div>
      )}

      {/* Add / Edit Experiment Form */}
      {showAddForm && (
        <form onSubmit={handleAddExperiment} className="ax-card border-t-[3px] border-t-[#1A64F0] rounded-[20px] p-4 space-y-3">
          <p className="text-[12px] font-extrabold uppercase tracking-wider text-[#1A64F0] dark:text-[#60A5FA]">
            {editingExpId ? 'Edit Experiment Run' : 'Log New Experiment'}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Model / Run name (e.g. Random Forest v2) *"
              className="h-10 px-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
            />
            <input
              value={form.dataset}
              onChange={(e) => setForm({ ...form, dataset: e.target.value })}
              placeholder="Dataset (e.g. Heart Disease v1)"
              className="h-10 px-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <input
              type="number"
              step="0.01"
              min="0"
              max="100"
              value={form.accuracy}
              onChange={(e) => setForm({ ...form, accuracy: e.target.value })}
              placeholder="Accuracy %"
              className="h-10 px-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
            />
            <input
              type="number"
              step="0.01"
              min="0"
              max="100"
              value={form.precision}
              onChange={(e) => setForm({ ...form, precision: e.target.value })}
              placeholder="Precision %"
              className="h-10 px-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
            />
            <input
              type="number"
              step="0.01"
              min="0"
              max="100"
              value={form.recall}
              onChange={(e) => setForm({ ...form, recall: e.target.value })}
              placeholder="Recall %"
              className="h-10 px-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
            />
            <input
              type="number"
              step="0.01"
              min="0"
              max="100"
              value={form.f1Score}
              onChange={(e) => setForm({ ...form, f1Score: e.target.value })}
              placeholder="F1-Score %"
              className="h-10 px-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
            />
            <input
              type="number"
              step="0.0001"
              min="0"
              value={form.loss}
              onChange={(e) => setForm({ ...form, loss: e.target.value })}
              placeholder="Loss (opt.)"
              className="col-span-2 sm:col-span-1 h-10 px-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12px] font-semibold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
            />
          </div>

          <input
            value={form.notes}
            onChange={(e) => setForm({ ...form, notes: e.target.value })}
            placeholder="Hyperparameters / notes (optional)"
            className="w-full h-10 px-3 rounded-[11px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#DCE8FA] dark:border-[#1E2E52] text-[12px] font-medium text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
          />

          <div className="flex gap-2">
            <button
              type="submit"
              className="flex-1 h-10 rounded-[12px] gradient-btn text-[12.5px] font-extrabold cursor-pointer"
            >
              {editingExpId ? 'Update Experiment' : 'Log Experiment'}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowAddForm(false);
                setEditingExpId(null);
              }}
              className="px-4 h-10 rounded-[12px] bg-slate-100 dark:bg-slate-800 text-[#475569] dark:text-slate-300 text-[12px] font-bold cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Visual Model Comparison Chart */}
      {workspace.experiments.length >= 2 && (
        <div className="ax-card border-t-[3px] border-t-[#1A64F0] rounded-[20px] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <BarChart3 size={16} className="text-[#1A64F0]" />
              <h4 className="text-[13px] font-extrabold text-[#0F172A] dark:text-white">
                Model Comparison Chart
              </h4>
            </div>
            <div className="flex items-center gap-1 bg-[#EBF3FF] dark:bg-[#111B33] p-0.5 rounded-[10px] overflow-x-auto no-scrollbar">
              {(['f1Score', 'accuracy', 'precision', 'recall', 'loss'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setChartMetric(m)}
                  className={`shrink-0 px-2 py-1 rounded-[8px] text-[10px] font-extrabold cursor-pointer ${
                    chartMetric === m
                      ? 'bg-[#1A64F0] text-white'
                      : 'text-[#475569] dark:text-slate-300'
                  }`}
                >
                  {CHART_METRIC_META[m]}
                </button>
              ))}
            </div>
          </div>

          {chartMetric === 'loss' && (
            <p className="text-[10.5px] font-bold text-[#1A64F0] dark:text-[#93C5FD]">
              Loss comparison — lower is better
            </p>
          )}

          {chartItems.length === 0 ? (
            <p className="text-[11.5px] text-center text-[#64748B] py-3">
              No {CHART_METRIC_META[chartMetric]} values logged yet.
            </p>
          ) : (
            <div className="space-y-2.5 pt-1">
              {(() => {
                const maxLoss =
                  chartMetric === 'loss'
                    ? Math.max(...chartItems.map((c) => Number(c.loss ?? 0)), 0.0001)
                    : 100;
                const minLoss =
                  chartMetric === 'loss'
                    ? Math.min(...chartItems.map((c) => Number(c.loss ?? Infinity)))
                    : Infinity;
                return chartItems.map((exp) => {
                  const value = Number(exp[chartMetric] ?? 0);
                  const isBest =
                    chartMetric === 'loss' ? value === minLoss : exp.id === bestId;
                  const barPct =
                    chartMetric === 'loss'
                      ? Math.max(6, Math.min(100, Math.round((value / maxLoss) * 100)))
                      : Math.max(4, Math.min(100, value));
                  return (
                    <div key={exp.id} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-[11.5px]">
                        <span className="font-extrabold text-[#0F172A] dark:text-white truncate flex items-center gap-1.5">
                          {exp.name}
                          {isBest && (
                            <Trophy size={11} className="text-[#1A64F0] dark:text-[#60A5FA] shrink-0" />
                          )}
                        </span>
                        <span className="font-extrabold tabular-nums text-[#1A64F0] dark:text-[#93C5FD] shrink-0">
                          {chartMetric === 'loss' ? value : `${value}%`}
                        </span>
                      </div>
                      <div className="h-3 rounded-full bg-[#EBF3FF] dark:bg-[#111B33] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            isBest
                              ? 'bg-gradient-to-r from-[#1A64F0] to-[#3B82F6]'
                              : 'bg-[#93C5FD] dark:bg-[#2563EB]/70'
                          }`}
                          style={{ width: `${barPct}%` }}
                        />
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          )}
        </div>
      )}

      {/* Side-by-Side Experiment Comparison */}
      {workspace.experiments.length >= 2 && (() => {
        const expA =
          workspace.experiments.find((e) => e.id === compareAId) ||
          workspace.experiments[1] ||
          workspace.experiments[0];
        const expB =
          workspace.experiments.find((e) => e.id === compareBId) ||
          workspace.experiments[0];
        const deltas = computeExperimentDelta(expA, expB);

        return (
          <div className="ax-card border-t-[3px] border-t-[#1A64F0] rounded-[20px] p-4 space-y-3">
            <div className="flex items-center gap-2">
              <ArrowLeftRight size={15} className="text-[#1A64F0]" />
              <h4 className="text-[13px] font-extrabold text-[#0F172A] dark:text-white">
                Compare Two Runs
              </h4>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={expA.id}
                onChange={(e) => setCompareAId(e.target.value)}
                aria-label="Baseline run A"
                className="h-9 px-2.5 rounded-[10px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#CFE0FC] dark:border-[#1E3A70] text-[11.5px] font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
              >
                {workspace.experiments.map((e) => (
                  <option key={e.id} value={e.id}>
                    A: {e.name}
                  </option>
                ))}
              </select>
              <select
                value={expB.id}
                onChange={(e) => setCompareBId(e.target.value)}
                aria-label="Comparison run B"
                className="h-9 px-2.5 rounded-[10px] bg-[#F5F8FF] dark:bg-[#111B33] border border-[#CFE0FC] dark:border-[#1E3A70] text-[11.5px] font-bold text-[#0F172A] dark:text-white outline-none focus:border-[#1A64F0]"
              >
                {workspace.experiments.map((e) => (
                  <option key={e.id} value={e.id}>
                    B: {e.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              {deltas.map((row) => (
                <div
                  key={row.key}
                  className="px-3 py-2 rounded-[11px] bg-[#F6F9FF] dark:bg-[#111B33] border border-[#E1ECFC] dark:border-[#1E2E52] flex items-center justify-between gap-2 text-[11.5px]"
                >
                  <span className="font-extrabold text-[#0F172A] dark:text-white">
                    {row.label}
                  </span>
                  <div className="flex items-center gap-2 tabular-nums">
                    <span className="text-[#64748B] dark:text-slate-400 font-semibold">
                      {row.valA !== undefined ? `${row.valA}${row.unit}` : '—'} →{' '}
                      <strong className="text-[#0F172A] dark:text-white">
                        {row.valB !== undefined ? `${row.valB}${row.unit}` : '—'}
                      </strong>
                    </span>
                    {row.delta !== null && (
                      <span
                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold ${
                          row.improved === true
                            ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : row.improved === false
                            ? 'bg-rose-50 dark:bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {row.delta > 0 ? `+${row.delta}` : row.delta}
                        {row.unit}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* Experiments List */}
      {workspace.experiments.length === 0 ? (
        <div className="ax-card rounded-[20px] p-6 text-center space-y-1.5">
          <FlaskConical size={22} className="mx-auto text-[#1A64F0]/75" />
          <p className="text-[13px] font-extrabold text-[#0F172A] dark:text-white">
            No experiments logged yet
          </p>
          <p className="text-[11.5px] text-[#64748B] dark:text-slate-400">
            Track Accuracy, Precision, Recall, F1-score & Loss to compare runs visually and export LaTeX tables.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {workspace.experiments.map((exp) => {
            const isBest = exp.id === bestId;
            return (
              <div
                key={exp.id}
                className={`ax-card rounded-[18px] p-4 space-y-2.5 border ${
                  isBest
                    ? 'border-[#1A64F0] dark:border-[#3B82F6] ring-1 ring-[#1A64F0]/20'
                    : 'border-[#DCE8FA] dark:border-[#1E2E52]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center flex-wrap gap-1.5">
                      <h4 className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white">
                        {exp.name}
                      </h4>
                      {isBest && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#1A64F0] text-white text-[10px] font-extrabold">
                          <Trophy size={10} />
                          Best Model
                        </span>
                      )}
                      {typeof exp.loss === 'number' && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-[10px] font-bold tabular-nums">
                          Loss: {exp.loss}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-semibold text-[#64748B] dark:text-slate-400 mt-0.5">
                      {exp.dataset}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditExp(exp)}
                      className="w-8 h-8 rounded-[10px] bg-[#EBF3FF] dark:bg-[#1A64F0]/20 text-[#1A64F0] dark:text-[#93C5FD] flex items-center justify-center shrink-0 cursor-pointer"
                      title="Edit experiment"
                    >
                      <Pencil size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteExperiment(exp)}
                      className="w-8 h-8 rounded-[10px] bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-300 flex items-center justify-center shrink-0 cursor-pointer"
                      title="Delete experiment"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2">
                  {[
                    { label: 'Accuracy', val: exp.accuracy },
                    { label: 'Precision', val: exp.precision },
                    { label: 'Recall', val: exp.recall },
                    { label: 'F1-Score', val: exp.f1Score },
                  ].map((m) => (
                    <div
                      key={m.label}
                      className="rounded-[12px] bg-[#F4F8FF] dark:bg-[#111B33] border border-[#E1ECFC] dark:border-[#1E2E52] px-2 py-2 text-center"
                    >
                      <p className="text-[9.5px] font-bold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                        {m.label}
                      </p>
                      <p className="text-[13px] font-extrabold tabular-nums text-[#0F172A] dark:text-white mt-0.5">
                        {typeof m.val === 'number' ? `${m.val}%` : '—'}
                      </p>
                    </div>
                  ))}
                </div>

                {exp.notes && (
                  <p className="text-[11.5px] text-[#475569] dark:text-slate-300 leading-relaxed pt-0.5">
                    {exp.notes}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Dataset Explorer (In-Browser CSV / JSON Analyzer) */}
      <div className="ax-card rounded-[20px] p-4 space-y-3 border border-[#CFE0FC] dark:border-[#1E3A70] border-t-[3px] border-t-[#1A64F0]">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-[12px] bg-[#1A64F0] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Database size={17} />
            </div>
            <div>
              <h3 className="text-[13.5px] font-extrabold text-[#0F172A] dark:text-white">
                Dataset Explorer
              </h3>
              <p className="text-[11px] font-medium text-[#64748B] dark:text-slate-400">
                Inspect CSV / JSON locally (missing values & quality flags)
              </p>
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.json,text/csv,application/json"
            className="hidden"
            onChange={handleInspectDataset}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="h-9 px-3 rounded-[11px] bg-[#1A64F0] text-white text-[11.5px] font-extrabold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <Upload size={13} />
            Inspect
          </button>
        </div>

        {datasetError && (
          <div className="px-3 py-2.5 rounded-[12px] bg-rose-50 dark:bg-rose-500/12 border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-200 text-[11.5px] font-semibold flex items-start gap-2">
            <AlertCircle size={15} className="shrink-0 mt-0.5" />
            <span>{datasetError}</span>
          </div>
        )}

        {datasetPreview && (
          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-[12px] bg-[#EBF3FF] dark:bg-[#111B33] border border-[#CFE0FC] dark:border-[#1E3A70]">
              <div className="min-w-0">
                <p className="text-[12px] font-extrabold text-[#0F172A] dark:text-white truncate">
                  {datasetFileName}
                </p>
                <p className="text-[11px] font-bold text-[#1A64F0] dark:text-[#60A5FA] tabular-nums">
                  {datasetPreview.rowCount} rows · {datasetPreview.colCount} columns (local preview only)
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDatasetPreview(null);
                  setDatasetFileName(null);
                }}
                className="w-7 h-7 rounded-lg bg-white dark:bg-[#0D162E] text-[#64748B] flex items-center justify-center shrink-0 cursor-pointer"
                aria-label="Clear dataset preview"
              >
                <X size={14} />
              </button>
            </div>

            {(() => {
              const highMissing = datasetPreview.columnStats.filter(
                (c) => datasetPreview.rowCount > 0 && c.missing / datasetPreview.rowCount > 0.1
              );
              const constantCols = datasetPreview.columnStats.filter(
                (c) => c.uniqueCount <= 1 && c.missing < datasetPreview.rowCount
              );
              if (highMissing.length === 0 && constantCols.length === 0) return null;
              return (
                <div className="px-3 py-2.5 rounded-[12px] bg-amber-50 dark:bg-amber-500/12 border border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-200 text-[11px] font-semibold space-y-1">
                  <div className="flex items-center gap-1.5 font-extrabold">
                    <AlertTriangle size={13} />
                    <span>Dataset Quality Alerts</span>
                  </div>
                  {highMissing.length > 0 && (
                    <p>
                      High missing (&gt;10%): {highMissing.map((c) => `${c.name} (${c.missing})`).join(', ')}
                    </p>
                  )}
                  {constantCols.length > 0 && (
                    <p>
                      Constant column (1 unique value): {constantCols.map((c) => c.name).join(', ')}
                    </p>
                  )}
                </div>
              );
            })()}

            <div className="space-y-1.5">
              <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#1A64F0] dark:text-[#60A5FA]">
                Column Statistics
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[220px] overflow-y-auto pr-0.5">
                {datasetPreview.columnStats.map((col) => (
                  <div
                    key={col.name}
                    className="rounded-[12px] bg-[#F6F9FF] dark:bg-[#111B33] border border-[#E2ECFC] dark:border-[#1E2E52] px-3 py-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11.5px] font-extrabold text-[#0F172A] dark:text-white truncate">
                        {col.name}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                          col.missing > 0
                            ? 'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            : 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {col.missing} missing
                      </span>
                    </div>
                    <p className="text-[10.5px] font-medium text-[#475569] dark:text-slate-400 mt-1 tabular-nums">
                      {col.numeric
                        ? `Min: ${col.min} · Max: ${col.max} · Mean: ${col.mean}`
                        : `Categorical · ${col.uniqueCount} unique`}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="text-[10.5px] font-extrabold uppercase tracking-wider text-[#64748B] dark:text-slate-400">
                Preview (First {datasetPreview.previewRows.length} rows)
              </p>
              <div className="overflow-x-auto rounded-[12px] border border-[#DCE8FA] dark:border-[#1E2E52]">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className="bg-[#EEF4FF] dark:bg-[#142244] border-b border-[#DCE8FA] dark:border-[#1E2E52]">
                      {datasetPreview.headers.map((h) => (
                        <th
                          key={h}
                          className="px-2.5 py-1.5 font-extrabold text-[#1A64F0] dark:text-[#93C5FD] whitespace-nowrap"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF3FB] dark:divide-[#1E2E52]">
                    {datasetPreview.previewRows.map((row, rIdx) => (
                      <tr key={rIdx} className="bg-white dark:bg-[#0E172E]">
                        {datasetPreview.headers.map((h) => (
                          <td
                            key={`${rIdx}-${h}`}
                            className="px-2.5 py-1.5 text-[#334155] dark:text-slate-300 whitespace-nowrap max-w-[160px] truncate"
                          >
                            {row[h] || <span className="text-amber-500 italic">empty</span>}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
