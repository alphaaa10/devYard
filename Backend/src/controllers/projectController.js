const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const AdmZip = require('adm-zip');
const tmp = require('tmp');
const { S3Client, GetObjectCommand } = require('@aws-sdk/client-s3');
const prisma = require('../models/db');
const config = require('../config');
const { uploadBuffer } = require('../services/storageService');
const { pushProjectDirectory, forkRepo } = require('../services/githubService');
const { requestAnalysis } = require('../services/aiService');
const { enqueueProjectAnalysis, getProjectAnalysisStatus } = require('../services/analysisQueueService');
const { analyzeCodebase } = require('../services/codebaseAnalyzerService');

// Normalize raw AI analysis response from ML server into consistent fields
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
    try { return JSON.stringify(report.summary); } catch { return String(report.summary); }
  })();
  // Health can be under health or health_report (FastAPI returns health_report)
  let rawHealth = report.health || report.health_report || null;
  let healthString = null;
  if (rawHealth) {
    if (typeof rawHealth === 'string') healthString = rawHealth;
    else { try { healthString = JSON.stringify(rawHealth); } catch { healthString = String(rawHealth); } }
  }
  // Next steps roadmap may be nested in summary.suggested_roadmap
  let nextSteps = null;
  if (summaryObj && summaryObj.suggested_roadmap) {
    if (Array.isArray(summaryObj.suggested_roadmap)) nextSteps = summaryObj.suggested_roadmap.join('\n');
    else nextSteps = String(summaryObj.suggested_roadmap);
  } else if (report.next_steps || report.nextSteps) {
    const ns = report.next_steps || report.nextSteps;
    nextSteps = Array.isArray(ns) ? ns.join('\n') : String(ns);
  }
  // Derive keywords from tech_stack if present
  let keywords = null;
  if (summaryObj && Array.isArray(summaryObj.tech_stack)) {
    keywords = summaryObj.tech_stack.map(s => String(s).trim()).filter(Boolean).join(',');
  } else if (Array.isArray(report.keywords)) {
    keywords = report.keywords.join(',');
  } else if (typeof report.keywords === 'string') {
    keywords = report.keywords;
  }
  return { summaryString, summaryObject: summaryObj, healthString, nextSteps, keywords };
}

async function listProjects(req, res) {
  try {
    const rows = await prisma.project.findMany({
      select: { id: true, title: true, description: true, botRepoFullName: true, aiSummary: true, keywords: true, createdAt: true },
      orderBy: { id: 'desc' }
    });
    res.json({ projects: rows });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Failed to list projects' });
  }
}

// Raw list with all columns (use with care; no field filtering)
async function listProjectsRaw(req, res) {
  try {
    const rows = await prisma.project.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true, title: true, name: true, description: true, originalRepoUrl: true, repoUrl: true,
        botRepoFullName: true, ownerUserId: true, category: true, languages: true, reasonHalted: true,
        documentationUrl: true, demoUrl: true, s3ObjectKey: true, s3ObjectUrl: true, sourceType: true,
        keywords: true, aiSummary: true, aiNextSteps: true, aiHealth: true, aiLastGeneratedAt: true,
        createdAt: true, updatedAt: true
        // searchVector excluded - tsvector not supported by Prisma
      }
    });
    res.json({ projects: rows });
  } catch (e) {
    console.error('[listProjectsRaw]', e);
    res.status(500).json({ error: 'Failed to list projects raw' });
  }
}

async function uploadZip(req, res) {
  if (!req.file) return res.status(400).json({ error: 'ZIP file required (field "file")' });
  // Save file to storage (S3/local)
  const key = `uploads/${Date.now()}_${req.file.originalname}`;
  await uploadBuffer(key, req.file.buffer, req.file.mimetype);

  // Unzip to temp dir
  const tempDir = tmp.dirSync({ unsafeCleanup: true }).name;
  const zipPath = path.join(tempDir, 'upload.zip');
  await fs.promises.writeFile(zipPath, req.file.buffer);
  const zip = new AdmZip(zipPath);
  zip.extractAllTo(tempDir, true);

  // Determine repo name: userId_projectIdRandom later; for initial push: userId_<random>
  const random = crypto.randomBytes(3).toString('hex');
  const repoName = `${req.user.id}_${random}`;
  const fullName = await pushProjectDirectory(tempDir, repoName);

  const project = await prisma.project.create({ data: { ownerUserId: req.user.id, botRepoFullName: fullName, title: req.file.originalname.replace(/\.zip$/i, '').slice(0, 80) }, select: { id: true } });
  res.json({ projectId: project.id, repo: fullName });
}

async function uploadGitHubUrl(req, res) {
  const { url, title } = req.body;
  if (!url) return res.status(400).json({ error: 'url required' });
  // Clone public repo into temp then push into bot org namespace
  const tempDir = tmp.dirSync({ unsafeCleanup: true }).name;
  const git = require('simple-git')({ baseDir: tempDir });
  await git.clone(url, tempDir);
  // Remove existing .git to re-init
  await fs.promises.rm(path.join(tempDir, '.git'), { recursive: true, force: true });
  const repoName = `${req.user.id}_${crypto.randomBytes(3).toString('hex')}`;
  const fullName = await pushProjectDirectory(tempDir, repoName);
  const project = await prisma.project.create({ data: { ownerUserId: req.user.id, originalRepoUrl: url, botRepoFullName: fullName, title: title || repoName }, select: { id: true } });
  res.json({ projectId: project.id, repo: fullName });
}

// Helper to stream S3 body to buffer
async function streamToBuffer(stream) {
  if (Buffer.isBuffer(stream)) return stream;
  return new Promise((resolve, reject) => {
    const chunks = [];
    stream.on('data', d => chunks.push(d));
    stream.on('error', reject);
    stream.on('end', () => resolve(Buffer.concat(chunks)));
  });
}

function parseS3ObjectUrl(url) {
  if (url.startsWith('s3://')) {
    const noProto = url.slice(5);
    const idx = noProto.indexOf('/');
    return { bucket: noProto.slice(0, idx), key: noProto.slice(idx + 1) };
  }
  try {
    const u = new URL(url);
    const host = u.hostname.split('.');
    // virtual-hosted style bucket.s3.region.amazonaws.com / bucket.s3.amazonaws.com / bucket.s3-accelerate.amazonaws.com
    if (host.length >= 3 && host[1].startsWith('s3')) {
      return { bucket: host[0], key: u.pathname.replace(/^\//, '') };
    }
    // path style s3.region.amazonaws.com/bucket/key
    if (host[0].startsWith('s3')) {
      const parts = u.pathname.replace(/^\//, '').split('/');
      const bucket = parts.shift();
      return { bucket, key: parts.join('/') };
    }
  } catch (e) { /* ignore */ }
  throw new Error('Unrecognized S3 object URL');
}

async function fetchUrlToBuffer(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed: ${res.status} ${res.statusText}`);
  const arrayBuf = await res.arrayBuffer();
  return Buffer.from(arrayBuf);
}

async function uploadS3Zip(req, res) {
  const body = req.body || {};
  const s3Url = body.projectFileUrl || body.s3Url;
  if (!s3Url) return res.status(400).json({ error: 'projectFileUrl required' });
  if (!/\.zip($|\?)/i.test(s3Url)) return res.status(400).json({ error: 'URL must reference a .zip' });
  // Auth now REQUIRED because Project.owner is a mandatory relation (ownerUserId cannot be null)
  if (!req.user || !req.user.id) {
    return res.status(401).json({ error: 'Authentication required to import project' });
  }
  const userId = req.user.id;
  let parsed;
  try { parsed = parseS3ObjectUrl(s3Url); } catch (e) { return res.status(400).json({ error: e.message }); }
  const region = config.s3.region || process.env.S3_REGION;
  // Explicitly provide credentials because we use custom env var names (S3_ACCESS_KEY_ID, etc.)
  // The AWS SDK default provider chain expects AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY, so without this
  // it throws CredentialsProviderError.
  const hasCreds = !!(config.s3.accessKeyId && config.s3.secretAccessKey);
  const isPresigned = /[?&]X-Amz-Signature=/i.test(s3Url) || /[?&]X-Amz-Credential=/i.test(s3Url);
  let s3Client = null;
  if (hasCreds) {
    s3Client = new S3Client({
      region,
      endpoint: config.s3.endpoint || undefined,
      forcePathStyle: config.s3.forcePathStyle,
      credentials: {
        accessKeyId: config.s3.accessKeyId,
        secretAccessKey: config.s3.secretAccessKey
      }
    });
  } else if (!isPresigned) {
    // We have neither credentials nor a presigned URL -> cannot proceed.
    return res.status(500).json({ error: 'Server lacks S3 credentials and URL is not presigned' });
  }
  try {
    let zipBuffer;
    if (isPresigned) {
      // Direct HTTPS download of the presigned URL (does not need credentials)
      zipBuffer = await fetchUrlToBuffer(s3Url);
    } else {
      // Download via AWS SDK using provided credentials
      const obj = await s3Client.send(new GetObjectCommand({ Bucket: parsed.bucket, Key: parsed.key }));
      zipBuffer = await streamToBuffer(obj.Body);
    }
    // Extract
    const tempDir = tmp.dirSync({ unsafeCleanup: true }).name;
    const zip = new AdmZip(zipBuffer);
    zip.extractAllTo(tempDir, true);
    // Repo naming
    const repoName = `${(req.user && req.user.id) ? req.user.id : 'user'}_${crypto.randomBytes(3).toString('hex')}`;
    const fullName = await pushProjectDirectory(tempDir, repoName);
    // Insert project metadata
    const languagesVal = Array.isArray(body.languages) ? JSON.stringify(body.languages)
      : (body.languages ? JSON.stringify([body.languages]) : null);
    const project = await prisma.project.create({
      data: {
        ownerUserId: userId,
        originalRepoUrl: s3Url,
        botRepoFullName: fullName,
        title: (body.title || repoName).slice(0, 80),
        description: body.description || null,
        category: body.category || null,
        languages: languagesVal,
        reasonHalted: body.reasonHalted || null,
        documentationUrl: body.documentation || body.documentationUrl || null,
        demoUrl: body.demo || body.demoUrl || null,
        s3ObjectKey: body.projectFileKey || parsed.key,
        s3ObjectUrl: s3Url,
        sourceType: 's3_zip'
      },
      select: { id: true }
    });
    // Optional AI
    let report = null;
    let analysisJob = null;
    const analyze = body.analyze !== undefined ? !!body.analyze : true;
    const llmProvider = (body.llmProvider || body.llm_provider || config.ai.llmProvider || 'groq').toLowerCase();
    if (analyze) {
      try {
        console.log(`[uploadS3Zip] Queueing staged AI analysis for ${fullName}...`);
        analysisJob = await enqueueProjectAnalysis({
          projectId: project.id,
          repoFullName: fullName,
          llmProvider
        });
      } catch (e) {
        console.error('[uploadS3Zip] AI analysis queueing failed:', e);
      }
    }
    const repoUrl = `https://github.com/${fullName}`;
    console.log("Analysis completed ....")
    res.json({
      projectId: project.id,
      repo: fullName,
      repoUrl,
      analyzed: !!report,
      analysisStatus: analysisJob ? 'queued' : (analyze ? 'failed_to_queue' : 'skipped'),
      analysisJobId: analysisJob?.jobId || null,
      report,
      metadata: {
        title: body.title || repoName,
        description: body.description || null,
        category: body.category || null,
        languages: Array.isArray(body.languages) ? body.languages : (body.languages ? [body.languages] : []),
        reasonHalted: body.reasonHalted || null,
        documentation: body.documentation || body.documentationUrl || null,
        demo: body.demo || body.demoUrl || null,
        projectFileKey: body.projectFileKey || parsed.key,
        projectFileUrl: s3Url
      }
    });
  } catch (e) {
    console.error('[uploadS3Zip]', e);
    res.status(500).json({ error: 'Failed to import S3 zip', detail: e.message });
  }
}

async function analyzeProject(req, res) {
  const id = req.params.projectId || req.params.id; // support either param name; IDs are cuid strings
  const project = await prisma.project.findUnique({ where: { id }, select: { id: true, botRepoFullName: true, ownerUserId: true } });
  if (!project) return res.status(404).json({ error: 'Project not found' });
  if (project.ownerUserId !== req.user?.id) {
    // allow any authenticated user for now
  }
  try {
    const llmProvider = (req.body?.llmProvider || req.body?.llm_provider || config.ai.llmProvider || 'groq').toLowerCase();
    const queued = await enqueueProjectAnalysis({
      projectId: id,
      repoFullName: project.botRepoFullName,
      llmProvider
    });
    res.status(202).json({
      queued: true,
      jobId: queued.jobId,
      status: 'queued',
      llmProvider: queued.llmProvider
    });
  } catch (e) {
    console.error('[analyzeProject] AI analysis queue failed:', e);
    res.status(502).json({ error: 'AI queue failed', detail: e.message });
  }
}

async function getAnalysisStatus(req, res) {
  const projectId = req.params.projectId || req.params.id;
  try {
    const project = await prisma.project.findUnique({ where: { id: projectId }, select: { id: true } });
    if (!project) return res.status(404).json({ error: 'Project not found' });

    const status = await getProjectAnalysisStatus(projectId);
    return res.json({ projectId, ...status });
  } catch (e) {
    console.error('[getAnalysisStatus]', e);
    return res.status(500).json({ error: 'Failed to fetch analysis status', detail: e.message });
  }
}

async function adoptProject(req, res) {
  const id = req.params.projectId || req.params.id; // cuid string
  try {
    const project = await prisma.project.findUnique({ where: { id }, select: { id: true, botRepoFullName: true } });
    if (!project) return res.status(404).json({ error: 'Not found' });
    const newName = `${project.botRepoFullName.split('/')[1]}_adopt_${req.user.id}`.slice(0, 90);
    const fullName = await forkRepo(project.botRepoFullName, newName);
    const adoption = await prisma.adoption.create({ data: { projectId: id, adopterUserId: req.user.id, forkFullName: fullName }, select: { id: true } });
    res.json({ adoptionId: adoption.id, fork: fullName });
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: 'Fork failed', detail: e.message });
  }
}

// GET /api/projects/:projectId - full project with related entities
async function getProject(req, res) {
  const projectId = req.params.projectId || req.params.id; // support either param naming
  try {
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: {
        id: true,
        title: true,
        name: true,
        description: true,
        originalRepoUrl: true,
        repoUrl: true,
        botRepoFullName: true,
        ownerUserId: true,
        category: true,
        languages: true,
        reasonHalted: true,
        documentationUrl: true,
        demoUrl: true,
        s3ObjectKey: true,
        s3ObjectUrl: true,
        sourceType: true,
        keywords: true,
        aiSummary: true,
        aiNextSteps: true,
        aiHealth: true,
        aiLastGeneratedAt: true,
        // searchVector excluded - tsvector type not supported by Prisma
        createdAt: true,
        updatedAt: true,
        aiReports: { orderBy: { createdAt: 'desc' }, take: 20 },
        contributions: { orderBy: { createdAt: 'desc' }, take: 50 },
        snapshots: { orderBy: { createdAt: 'desc' }, take: 25 },
        sessions: { orderBy: { createdAt: 'desc' }, take: 25 },
        adoptions: true,
        owner: { select: { id: true, email: true, name: true } }
      }
    });
    if (!project) return res.status(404).json({ error: 'Project not found' });
    // Derive helpful parsed fields
    let languages = [];
    try { if (project.languages) languages = JSON.parse(project.languages); } catch { /* ignore */ }

    // Parse aiHealth string to object for frontend
    let healthReport = null;
    if (project.aiHealth) {
      try {
        healthReport = JSON.parse(project.aiHealth);
      } catch (e) {
        console.error('[getProject] Failed to parse aiHealth:', e);
      }
    }

    // Parse aiSummary if it's JSON
    let aiSummary = project.aiSummary;
    let aiInsights = null;
    if (aiSummary) {
      try {
        // Try to parse as JSON first
        aiInsights = JSON.parse(aiSummary);
      } catch {
        // If it fails, it's a plain string, which is fine
      }
    }

    const latestStatus = project.aiReports.find((r) => r.kind === 'analysis_status');
    const response = {
      ...project,
      languagesParsed: languages,
      health_report: healthReport,  // Add parsed health report
      healthReport: healthReport,    // Alias for compatibility
      summary: aiInsights || aiSummary,  // Parsed or raw summary
      ai_summary: aiInsights || aiSummary,  // Alias
      analysisStatus: latestStatus?.report?.status || 'idle',
      analysisStatusMeta: latestStatus?.report || null,
      stats: {
        contributionCount: project.contributions.length,
        sessionCount: project.sessions.length,
        adoptionCount: project.adoptions.length,
        aiReportCount: project.aiReports.length
      }
    };
    res.json(response);
  } catch (e) {
    console.error('[getProject]', e);
    res.status(500).json({ error: 'Failed to load project', detail: e.message });
  }
}

// Full text search endpoint using raw SQL for flexibility
async function searchProjects(req, res) {
  const q = (req.query.q || '').toString().trim();
  if (!q) return res.json({ projects: [] });
  try {
    // Use plainto_tsquery for simplicity; could switch to websearch_to_tsquery for richer syntax.
    const rows = await prisma.$queryRawUnsafe(
      `SELECT id, title, description, "botRepoFullName" as "botRepoFullName", "aiSummary", keywords,
              ts_rank("searchVector", plainto_tsquery('english', $1)) AS rank
         FROM "Project"
        WHERE "searchVector" @@ plainto_tsquery('english', $1)
        ORDER BY rank DESC
        LIMIT 50`, q
    );
    res.json({ projects: rows });
  } catch (e) {
    console.error('[searchProjects]', e);
    res.status(500).json({ error: 'Search failed' });
  }
}

// Health timeline from AiReport history (last N entries)
async function getHealthTimeline(req, res) {
  const projectId = req.params.projectId;
  try {
    const reports = await prisma.aiReport.findMany({
      where: { projectId },
      orderBy: { createdAt: 'asc' },
      take: 100
    });
    const timeline = reports.map(r => {
      let health = null;
      if (r.report && typeof r.report === 'object') {
        health = r.report.health || r.report.health_report || null;
      }
      return {
        id: r.id,
        createdAt: r.createdAt,
        health,
      };
    });
    res.json({ projectId, timeline });
  } catch (e) {
    console.error('[getHealthTimeline]', e);
    res.status(500).json({ error: 'Failed to load health timeline' });
  }
}

// Streaming re-analysis (Server-Sent Events) for updated summary
async function streamReanalyze(req, res) {
  const id = req.params.projectId;
  const project = await prisma.project.findUnique({ where: { id }, select: { botRepoFullName: true } });
  if (!project) return res.status(404).json({ error: 'Project not found' });
  // Setup SSE headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
  function send(evt, data) {
    res.write(`event: ${evt}\n`);
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  }
  try {
    send('status', { phase: 'fetching' });
    // Call existing requestAnalysis (non-stream) then break into chunks for UI
    const llmProvider = (req.query?.llmProvider || req.query?.llm_provider || config.ai.llmProvider || 'groq').toLowerCase();
    const report = await requestAnalysis(project.botRepoFullName, { llmProvider });
    send('status', { phase: 'analyzed' });
    // Normalize and persist
    const norm = normalizeAiReport(report);
    // Use raw SQL to avoid searchVector deserialization issue
    const now = new Date().toISOString();
    await prisma.$executeRaw`
      UPDATE "Project"
      SET "aiSummary" = ${norm.summaryString || null},
          "aiHealth" = ${norm.healthString || null},
          "aiNextSteps" = ${norm.nextSteps || null},
          "aiLastGeneratedAt" = ${now}::timestamp,
          "keywords" = ${norm.keywords || null},
          "updatedAt" = NOW()
      WHERE "id" = ${id}
    `;
    await prisma.aiReport.create({ data: { projectId: id, report } });
    // Stream chunks of summary if large
    if (norm.summaryString) {
      const chunkSize = 400;
      for (let i = 0; i < norm.summaryString.length; i += chunkSize) {
        const part = norm.summaryString.slice(i, i + chunkSize);
        send('summary-chunk', { text: part });
      }
    }
    send('complete', { normalized: norm });
    res.end();
  } catch (e) {
    send('error', { message: e.message });
    res.end();
  }
}

module.exports = { listProjects, listProjectsRaw, uploadZip, uploadGitHubUrl, analyzeProject, adoptProject, uploadS3Zip, getProject, searchProjects, getHealthTimeline, streamReanalyze, getAnalysisStatus, getCodebaseMap };
// Additional helper to parse aiHealth string into structured object (for new health endpoint)
function parseHealthString(str) {
  if (!str) return null;
  try {
    return JSON.parse(str);
  } catch {
    return null;
  }
}

// GET /api/projects/:projectId/health
async function getProjectHealth(req, res) {
  const projectId = req.params.projectId;
  try {
    const project = await prisma.project.findUnique({ where: { id: projectId }, select: { id: true, aiHealth: true, aiLastGeneratedAt: true } });
    if (!project) return res.status(404).json({ error: 'Project not found' });
    const parsed = parseHealthString(project.aiHealth);
    // Derive simple readiness score if possible
    let readiness = null;
    if (parsed) {
      const keys = ['readme_is_present', 'build_successful', 'tests_found_and_passed'];
      let present = 0, total = 0;
      keys.forEach(k => { if (k in parsed) { total++; if (parsed[k]) present++; } });
      if (total > 0) readiness = present / total; // 0..1
    }
    return res.json({ projectId, health: parsed, readiness, generatedAt: project.aiLastGeneratedAt });
  } catch (e) {
    console.error('[getProjectHealth]', e);
    return res.status(500).json({ error: 'Failed to load health', detail: e.message });
  }
}

module.exports.getProjectHealth = getProjectHealth;
module.exports.getHealthTimeline = getHealthTimeline;
module.exports.streamReanalyze = streamReanalyze;
module.exports.getAnalysisStatus = getAnalysisStatus;

// GET /api/projects/:projectId/codebase-map
async function getCodebaseMap(req, res) {
  const projectId = req.params.projectId || req.params.id;
  try {
    const map = await analyzeCodebase(projectId);
    return res.json(map);
  } catch (e) {
    console.error('[getCodebaseMap]', e);
    return res.status(500).json({ error: 'Failed to generate codebase map', detail: e.message });
  }
}
module.exports.getCodebaseMap = getCodebaseMap;
