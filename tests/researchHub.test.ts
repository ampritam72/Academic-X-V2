/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { describe, expect, it } from 'bun:test';
import {
  analyzeDatasetText,
  buildAllCitationsText,
  buildBibTeXExport,
  buildDefenseSlideOutlineMarkdown,
  buildExperimentsCsv,
  buildExperimentsLatexTable,
  buildIcsForResearchMeetings,
  buildPaperMatrixCsv,
  buildPaperMatrixLatexTable,
  buildWorkspaceMarkdownSummary,
  computeChapterWritingStats,
  computeExperimentDelta,
  computeRoadmapProgress,
  createWorkspaceFromTemplate,
  duplicateWorkspace,
  extractResearchGaps,
  findDuplicatePaper,
  formatCitation,
  getBestExperimentId,
  getDateCountdownLabel,
  getDefaultChapters,
  getDefenseChecklistItems,
  getPaperReadingFunnel,
  parseBibTeXImport,
  parseRisImport,
  validateImportedWorkspace,
} from '../src/utils/researchUtils';
import type { ResearchExperiment, ResearchPaper } from '../src/types/research';

describe('Research Hub Utilities', () => {
  it('initializes workspace templates with 9 folders & 10 roadmap steps', () => {
    const ml = createWorkspaceFromTemplate({
      title: 'Disease Prediction with ML',
      type: 'thesis',
      template: 'ml_ai',
      supervisor: 'Dr. Test',
      year: '2026',
      ownerName: 'Pritam',
    });

    expect(ml.folders.length).toBe(9);
    expect(ml.folders[0].name).toBe('01 - Research Proposal');
    expect(ml.folders[8].name).toBe('09 - Final Thesis');
    expect(ml.roadmap.length).toBe(10);
    expect(ml.roadmap[0].status).toBe('in_progress');
    expect(ml.roadmap[1].status).toBe('pending');
    expect(ml.teamMembers).toEqual(['Pritam']);
  });

  it('computes roadmap progress accurately across pending, in_progress, and completed', () => {
    const ws = createWorkspaceFromTemplate({
      title: 'Survey Paper',
      type: 'paper',
      template: 'survey',
    });

    const initial = computeRoadmapProgress(ws.roadmap);
    expect(initial.completed).toBe(0);
    expect(initial.inProgress).toBe(1);
    expect(initial.pct).toBe(4); // Math.round(0.35 / 10 * 100)

    const updated = ws.roadmap.map((s, idx) => ({
      ...s,
      status: idx < 4 ? ('completed' as const) : idx === 4 ? ('in_progress' as const) : ('pending' as const),
    }));
    const mid = computeRoadmapProgress(updated);
    expect(mid.completed).toBe(4);
    expect(mid.inProgress).toBe(1);
    expect(mid.pct).toBe(44); // Math.round(4.35 / 10 * 100)
  });

  it('highlights best experiment by F1-score first, then Accuracy', () => {
    const exps: ResearchExperiment[] = [
      { id: 'e1', name: 'LogReg', dataset: 'DS', accuracy: 88, f1Score: 85, createdAt: 1 },
      { id: 'e2', name: 'XGBoost', dataset: 'DS', accuracy: 92, f1Score: 93.4, createdAt: 2 },
      { id: 'e3', name: 'SVM', dataset: 'DS', accuracy: 95, createdAt: 3 },
    ];
    // Notice SVM has higher accuracy (95), but XGBoost has F1 (93.4) which takes precedence in getBestExperimentId
    expect(getBestExperimentId(exps)).toBe('e2');
  });

  it('formats APA, IEEE, Harvard, and BibTeX citations cleanly with verification note in export', () => {
    const paper: ResearchPaper = {
      id: 'p1',
      title: 'Deep Learning for Medical Diagnosis',
      authors: 'A. Rahman, B. Karim',
      year: '2025',
      venue: 'IEEE Access',
      volume: '13',
      pages: '101-112',
      doi: '10.1109/ACCESS.2025.001',
      status: 'cited',
      verifiedManually: false,
      createdAt: 1,
    };

    expect(formatCitation(paper, 'APA')).toContain('A. Rahman, B. Karim (2025). Deep Learning for Medical Diagnosis.');
    expect(formatCitation(paper, 'IEEE', 3)).toContain('[3] A. Rahman, B. Karim, "Deep Learning for Medical Diagnosis,"');
    expect(formatCitation(paper, 'Harvard')).toContain("Available at: https://doi.org/10.1109/ACCESS.2025.001.");
    const bib = formatCitation(paper, 'BibTeX');
    expect(bib).toContain('@article{');
    expect(bib).toContain('doi={10.1109/ACCESS.2025.001}');

    const exportText = buildBibTeXExport([paper]);
    expect(exportText).toContain('verify all authors, venues, years, and DOIs manually');
  });

  it('analyzes CSV and JSON datasets with missing counts and numeric summary stats', () => {
    const csv = [
      'age,score,label',
      '20,85.5,pass',
      '22,,pass',
      '24,90.5,fail',
      '26,94.0,pass',
    ].join('\n');

    const csvRes = analyzeDatasetText(csv, 'students.csv');
    expect(csvRes.rowCount).toBe(4);
    expect(csvRes.colCount).toBe(3);
    const scoreCol = csvRes.columnStats.find((c) => c.name === 'score');
    expect(scoreCol?.numeric).toBe(true);
    expect(scoreCol?.missing).toBe(1);
    expect(scoreCol?.min).toBe(85.5);
    expect(scoreCol?.max).toBe(94);
    expect(scoreCol?.mean).toBe(90);

    const json = JSON.stringify([
      { id: 1, model: 'CNN', acc: 91 },
      { id: 2, model: 'ResNet', acc: null },
    ]);
    const jsonRes = analyzeDatasetText(json, 'runs.json');
    expect(jsonRes.rowCount).toBe(2);
    expect(jsonRes.headers).toEqual(['id', 'model', 'acc']);
    expect(jsonRes.columnStats.find((c) => c.name === 'acc')?.missing).toBe(1);
  });

  it('builds CSV & LaTeX tables cleanly for experiments and literature matrix', () => {
    const exps: ResearchExperiment[] = [
      { id: 'e1', name: 'CNN_v1', dataset: 'CIFAR', accuracy: 89.5, precision: 88, recall: 87, f1Score: 87.5, loss: 0.31, createdAt: 1 },
      { id: 'e2', name: 'ResNet_50', dataset: 'CIFAR', accuracy: 94.2, precision: 94, recall: 93.8, f1Score: 93.9, loss: 0.14, createdAt: 2 },
    ];
    const expCsv = buildExperimentsCsv(exps);
    expect(expCsv).toContain('Name,Dataset,Accuracy (%)');
    expect(expCsv).toContain('ResNet_50,CIFAR,94.2,94,93.8,93.9,0.14');

    const expTex = buildExperimentsLatexTable(exps);
    expect(expTex).toContain('\\textbf{ResNet\\_50}');
    expect(expTex).toContain('\\textbf{93.9}');

    const papers: ResearchPaper[] = [
      {
        id: 'p1',
        title: 'Graph Neural Nets',
        authors: 'S. Ahmed',
        year: '2024',
        venue: 'NeurIPS',
        status: 'read',
        verifiedManually: false,
        method: 'GNN',
        dataset: 'Cora',
        keyResult: '84.5%',
        limitation: 'High memory usage on large graphs',
        createdAt: 1,
      },
    ];
    expect(buildPaperMatrixCsv(papers)).toContain('Graph Neural Nets');
    const paperTex = buildPaperMatrixLatexTable(papers);
    expect(paperTex).toContain('Verify all paper details manually');
    expect(paperTex).toContain('84.5\\%');
  });

  it('extracts research gaps, reading funnel, countdown labels, markdown summary & validates JSON imports', () => {
    const ws = createWorkspaceFromTemplate({ title: 'Thesis Test', type: 'thesis', template: 'ml_ai' });
    ws.papers = [
      {
        id: 'p1',
        title: 'Paper A',
        authors: 'Author A',
        year: '2025',
        venue: 'IEEE',
        status: 'cited',
        verifiedManually: true,
        limitation: 'Small dataset size',
        createdAt: 1,
      },
      {
        id: 'p2',
        title: 'Paper B',
        authors: 'Author B',
        year: '2024',
        venue: 'ACM',
        status: 'reading',
        verifiedManually: false,
        limitation: '',
        createdAt: 2,
      },
    ];

    const gaps = extractResearchGaps(ws.papers);
    expect(gaps.length).toBe(1);
    expect(gaps[0].limitation).toBe('Small dataset size');

    const funnel = getPaperReadingFunnel(ws.papers);
    expect(funnel).toEqual({ toRead: 0, reading: 1, read: 0, cited: 1, unverified: 1 });

    expect(getDateCountdownLabel('2026-12-18', '2026-12-18').label).toBe('Today');
    expect(getDateCountdownLabel('2026-12-21', '2026-12-18').label).toBe('In 3d');
    expect(getDateCountdownLabel('2026-12-16', '2026-12-18').tone).toBe('overdue');

    const md = buildWorkspaceMarkdownSummary(ws);
    expect(md).toContain('# Thesis Test');
    expect(md).toContain('## Identified Research Gaps');
    expect(md).toContain('Verify Manually Against Original Sources');

    const imported = validateImportedWorkspace({ title: 'Restored Project', type: 'fyp', template: 'software' });
    expect(imported.title).toBe('Restored Project');
    expect(imported.folders.length).toBe(9);
    expect(imported.roadmap.length).toBe(10);
    expect(() => validateImportedWorkspace({})).toThrow();
  });

  it('builds bulk citations with manual verification notice, ICS events, workspace clone & defense checklist', () => {
    const ws = createWorkspaceFromTemplate({
      title: 'Edge Vision FYP',
      type: 'fyp',
      template: 'ml_ai',
    });
    ws.driveFolderId = 'drive-root-123';
    ws.driveJsonFileId = 'drive-json-456';
    ws.files = [
      {
        id: 'f1',
        folderId: ws.folders[0].id,
        name: 'proposal.pdf',
        mimeType: 'application/pdf',
        storage: 'drive',
        url: 'https://drive.google.com/file/d/abc/view',
        version: 'v1',
        createdAt: 1,
      },
    ];
    ws.papers = [
      {
        id: 'p1',
        title: 'Efficient Object Detection',
        authors: 'R. Islam',
        year: '2025',
        venue: 'CVPR',
        status: 'cited',
        verifiedManually: true,
        createdAt: 1,
      },
    ];
    ws.experiments = [
      { id: 'e1', name: 'YOLOv8n', dataset: 'Custom', accuracy: 91.2, f1Score: 90.8, createdAt: 1 },
    ];

    const apaBulk = buildAllCitationsText(ws.papers, 'APA');
    expect(apaBulk).toContain('References (APA Style)');
    expect(apaBulk).toContain('Verify all authors, titles, venues, years, and DOIs manually');
    expect(apaBulk).toContain('1. R. Islam (2025). Efficient Object Detection.');

    const ieeeBulk = buildAllCitationsText(ws.papers, 'IEEE');
    expect(ieeeBulk).toContain('[1] R. Islam');

    const ics = buildIcsForResearchMeetings(ws.title, [
      { id: 'm1', title: 'Proposal Defense', date: '2026-12-25', time: '10:30', location: 'Room 402', agenda: 'Slides' },
      { id: 'm2', title: 'Draft Deadline', date: '2026-12-30' },
    ]);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('DTSTART:20261225T103000');
    expect(ics).toContain('DTEND:20261225T113000');
    expect(ics).toContain('DTSTART;VALUE=DATE:20261230');
    expect(ics).toContain('SUMMARY:[Research] Proposal Defense');

    const cloned = duplicateWorkspace(ws);
    expect(cloned.id).not.toBe(ws.id);
    expect(cloned.title).toBe('Edge Vision FYP (Copy)');
    expect(cloned.driveFolderId).toBeUndefined();
    expect(cloned.files.length).toBe(0);
    expect(cloned.folders.length).toBe(9);
    expect(cloned.papers.length).toBe(1);

    const checklist = getDefenseChecklistItems(ws);
    expect(checklist.length).toBe(6);
    expect(checklist.find((i) => i.id === 'proposal_approved')?.autoDone).toBe(true);
    expect(checklist.find((i) => i.id === 'lit_verified')?.autoDone).toBe(true);
    expect(checklist.find((i) => i.id === 'results_exported')?.autoDone).toBe(true);
    expect(checklist.find((i) => i.id === 'final_pdf_uploaded')?.autoDone).toBe(false);
  });

  it('detects duplicate papers by normalized DOI or title and honors excludeId', () => {
    const papers: ResearchPaper[] = [
      {
        id: 'p1',
        title: 'Attention Is All You Need',
        authors: 'A. Vaswani',
        year: '2017',
        venue: 'NeurIPS',
        doi: 'https://doi.org/10.5555/3295222.3295349',
        status: 'cited',
        verifiedManually: true,
        createdAt: 1,
      },
    ];

    expect(findDuplicatePaper(papers, { doi: 'doi:10.5555/3295222.3295349' })?.reason).toBe('doi');
    expect(findDuplicatePaper(papers, { title: 'attention is all you need!' })?.reason).toBe('title');
    expect(findDuplicatePaper(papers, { title: 'Attention Is All You Need' }, 'p1')).toBeNull();
    expect(findDuplicatePaper(papers, { title: 'A Completely Different Paper' })).toBeNull();
  });

  it('parses BibTeX and RIS entries cleanly with nested braces and multi-authors', () => {
    const bib = `
      @inproceedings{rahman2025deep,
        title = {{Deep Learning} for Medical Imaging},
        author = {A. Rahman and B. Karim},
        booktitle = {IEEE CVPR},
        year = {2025},
        pages = {10--21},
        doi = {https://doi.org/10.1109/CVPR.2025.001}
      }
    `;
    const bibRes = parseBibTeXImport(bib);
    expect(bibRes.length).toBe(1);
    expect(bibRes[0].title).toBe('Deep Learning for Medical Imaging');
    expect(bibRes[0].authors).toBe('A. Rahman, B. Karim');
    expect(bibRes[0].venue).toBe('IEEE CVPR');
    expect(bibRes[0].pages).toBe('10-21');
    expect(bibRes[0].doi).toBe('10.1109/cvpr.2025.001');
    expect(bibRes[0].verifiedManually).toBe(false);

    const ris = [
      'TY  - JOUR',
      'TI  - Graph Learning for Health Records',
      'AU  - Karim, B.',
      'AU  - Islam, R.',
      'JO  - Nature Medicine',
      'PY  - 2024',
      'VL  - 30',
      'SP  - 112',
      'EP  - 125',
      'DO  - 10.1038/s41591-024-0001',
      'ER  -',
    ].join('\n');
    const risRes = parseRisImport(ris);
    expect(risRes.length).toBe(1);
    expect(risRes[0].title).toBe('Graph Learning for Health Records');
    expect(risRes[0].authors).toBe('Karim, B., Islam, R.');
    expect(risRes[0].pages).toBe('112-125');
    expect(risRes[0].year).toBe('2024');
  });

  it('tracks chapter writing progress, computes experiment deltas, and builds 10-slide defense outline', () => {
    const chapters = getDefaultChapters('thesis');
    expect(chapters.length).toBe(5);
    chapters[0].currentWords = 1800;
    chapters[0].status = 'done';
    chapters[1].currentWords = 1500;
    const stats = computeChapterWritingStats(chapters);
    expect(stats.totalWords).toBe(3300);
    expect(stats.doneCount).toBe(1);
    expect(stats.pct).toBeGreaterThan(0);

    const runA: ResearchExperiment = {
      id: 'a',
      name: 'Baseline',
      dataset: 'DS',
      accuracy: 85,
      precision: 84,
      recall: 83,
      f1Score: 83.5,
      loss: 0.42,
      createdAt: 1,
    };
    const runB: ResearchExperiment = {
      id: 'b',
      name: 'Proposed',
      dataset: 'DS',
      accuracy: 91,
      precision: 90,
      recall: 89,
      f1Score: 89.5,
      loss: 0.25,
      createdAt: 2,
    };
    const deltas = computeExperimentDelta(runA, runB);
    const f1 = deltas.find((d) => d.key === 'f1Score');
    const loss = deltas.find((d) => d.key === 'loss');
    expect(f1?.delta).toBe(6);
    expect(f1?.improved).toBe(true);
    expect(loss?.delta).toBe(-0.17);
    expect(loss?.improved).toBe(true);

    const ws = createWorkspaceFromTemplate({ title: 'Smart Health Thesis', type: 'thesis', template: 'ml_ai' });
    ws.experiments = [runA, runB];
    const outlineMd = buildDefenseSlideOutlineMarkdown(ws);
    expect(outlineMd).toContain('## Slide 1: Title Slide');
    expect(outlineMd).toContain('## Slide 10: References (Verify Manually)');
    expect(outlineMd).toContain('Manually verify all authors, titles, venues, years, and DOIs');
  });
});
