const prisma = require('../models/db');
const { requestProjectBrief, requestRoadmapFromBrief } = require('./aiService');

const queue = [];
const projectToJob = new Map();
let isProcessing = false;

function normalizeAiReport(report) {
  if (!report || typeof report !== 'object') {
    return {
      summaryString: null,
      summaryObject: null,
      healthString: null,
      nextSteps: null,
      keywords: null
    };
  }

  const summaryObj = report.summary && typeof report.summary === 'object' ? report.summary : null;
  const summaryString = (() => {
    if (!report.summary) return null;
    if (typeof report.summary === 'string') return report.summary;
    try {
      return JSON.stringify(report.summary);
    } catch {
      return String(report.summary);
    }
  })();

  const rawHealth = report.health || report.health_report || null;
  let healthString = null;
  if (rawHealth) {
    if (typeof rawHealth === 'string') healthString = rawHealth;
    else {
      try {
        healthString = JSON.stringify(rawHealth);
      } catch {
        healthString = String(rawHealth);
      }
    }
  }

  let nextSteps = null;
  if (summaryObj && summaryObj.what_it_should_do_next) {
    const ns = summaryObj.what_it_should_do_next;
    nextSteps = Array.isArray(ns) ? ns.join('\n') : String(ns);
  } else if (report.next_steps || report.nextSteps) {
    const ns = report.next_steps || report.nextSteps;
    nextSteps = Array.isArray(ns) ? ns.join('\n') : String(ns);
  }

  let keywords = null;
  if (summaryObj && Array.isArray(summaryObj.tech_stack)) {
    keywords = summaryObj.tech_stack.map((s) => String(s).trim()).filter(Boolean).join(',');
  }

  return { summaryString, summaryObject: summaryObj, healthString, nextSteps, keywords };
}

async function persistStatus(projectId, status, extra = {}) {
  const payload = {
    status,
    ...extra,
    updatedAt: new Date().toISOString()
  };

  await prisma.aiReport.create({
    data: {
      projectId,
      kind: 'analysis_status',
      report: payload
    }
  });

  return payload;
}

async function processNext() {
  if (isProcessing) return;
  if (queue.length === 0) return;

  isProcessing = true;
  const job = queue.shift();
  if (!job) {
    isProcessing = false;
    return;
  }

  try {
    await persistStatus(job.projectId, 'processing_brief', { jobId: job.jobId, llmProvider: job.llmProvider });
    const briefResponse = await requestProjectBrief(job.repoFullName, { llmProvider: job.llmProvider });
    const brief = briefResponse?.summary || {};
    await persistStatus(job.projectId, 'processing_roadmap', { jobId: job.jobId, llmProvider: job.llmProvider });

    const roadmapResponse = await requestRoadmapFromBrief(job.repoFullName, brief, { llmProvider: job.llmProvider });
    const report = {
      health_report: briefResponse?.health_report || briefResponse?.health || null,
      health: briefResponse?.health || briefResponse?.health_report || null,
      summary: {
        ...(brief && typeof brief === 'object' ? brief : {}),
        ...(roadmapResponse && typeof roadmapResponse === 'object' ? roadmapResponse : {})
      }
    };

    const norm = normalizeAiReport(report);
    const now = new Date().toISOString();

    await prisma.$executeRaw`
      UPDATE "Project"
      SET "aiSummary" = ${norm.summaryString || null},
          "aiHealth" = ${norm.healthString || null},
          "aiNextSteps" = ${norm.nextSteps || null},
          "aiLastGeneratedAt" = ${now}::timestamp,
          "keywords" = ${norm.keywords || null},
          "updatedAt" = NOW()
      WHERE "id" = ${job.projectId}
    `;

    await prisma.aiReport.create({
      data: {
        projectId: job.projectId,
        kind: 'analysis',
        report
      }
    });

    await persistStatus(job.projectId, 'completed', { jobId: job.jobId, llmProvider: job.llmProvider });
  } catch (error) {
    await persistStatus(job.projectId, 'failed', {
      jobId: job.jobId,
      llmProvider: job.llmProvider,
      error: error.message
    });
  } finally {
    projectToJob.delete(job.projectId);
    isProcessing = false;
    setImmediate(processNext);
  }
}

async function enqueueProjectAnalysis({ projectId, repoFullName, llmProvider }) {
  const existing = projectToJob.get(projectId);
  if (existing) {
    return {
      queued: true,
      duplicate: true,
      ...existing
    };
  }

  const job = {
    jobId: `job_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    projectId,
    repoFullName,
    llmProvider: (llmProvider || 'groq').toLowerCase(),
    queuedAt: new Date().toISOString()
  };

  queue.push(job);
  projectToJob.set(projectId, job);

  await persistStatus(projectId, 'queued', {
    jobId: job.jobId,
    llmProvider: job.llmProvider,
    queuePosition: queue.length
  });

  setImmediate(processNext);

  return {
    queued: true,
    duplicate: false,
    ...job,
    queuePosition: queue.length
  };
}

async function getProjectAnalysisStatus(projectId) {
  const inMemory = projectToJob.get(projectId);
  if (inMemory) {
    const queuePosition = Math.max(1, queue.findIndex((j) => j.projectId === projectId) + 1);
    return {
      status: 'queued',
      jobId: inMemory.jobId,
      llmProvider: inMemory.llmProvider,
      queuedAt: inMemory.queuedAt,
      queuePosition
    };
  }

  const latest = await prisma.aiReport.findFirst({
    where: {
      projectId,
      kind: 'analysis_status'
    },
    orderBy: { createdAt: 'desc' }
  });

  if (!latest || typeof latest.report !== 'object') {
    return { status: 'idle' };
  }

  return latest.report;
}

module.exports = {
  enqueueProjectAnalysis,
  getProjectAnalysisStatus
};
