const config = require('../config');

function withTimeoutSignal(timeoutMs) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  return { controller, timeoutId };
}

async function postJson(url, payload, timeoutMs) {
  const { controller, timeoutId } = withTimeoutSignal(timeoutMs);
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': config.ai.apiKey || ''
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    clearTimeout(timeoutId);
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`AI server error ${res.status}: ${body}`);
    }
    return await res.json();
  } catch (err) {
    clearTimeout(timeoutId);
    if (err.name === 'AbortError') {
      const seconds = Math.round(timeoutMs / 1000);
      throw new Error(`AI request timed out after ${seconds} seconds.`);
    }
    throw err;
  }
}

async function requestAnalysis(repoFullName, options = {}) {
  if (!config.ai.baseUrl) throw new Error('AI server base URL not configured');
  const url = `${config.ai.baseUrl.replace(/\/$/,'')}/analyze-repository`;
  console.log(`[aiService] Requesting repository analysis for: ${repoFullName}`);
  const timeoutMs = config.ai.repoAnalysisTimeoutMs;
  const llmProvider = (options.llmProvider || config.ai.llmProvider || 'groq').toLowerCase();
  
  try {
    const result = await postJson(
      url,
      {
        repo_url: `https://github.com/${repoFullName}.git`,
        llm_provider: llmProvider
      },
      timeoutMs
    );
    console.log(`[aiService] Repository analysis successful for ${repoFullName}`);
    return result;
  } catch (err) {
    if ((err.message || '').includes('timed out')) {
      console.error(`[aiService] Repository analysis timed out for ${repoFullName}`);
      throw new Error('AI analysis timed out. Try using a smaller repository or contact support.');
    }
    console.error(`[aiService] Repository analysis failed for ${repoFullName}:`, err.message);
    throw err;
  }
}

async function requestStagedAnalysis(repoFullName, options = {}) {
  if (!config.ai.baseUrl) throw new Error('AI server base URL not configured');
  const llmProvider = (options.llmProvider || config.ai.llmProvider || 'groq').toLowerCase();
  console.log(`[aiService] Starting staged analysis for ${repoFullName} provider=${llmProvider}`);
  const briefResponse = await requestProjectBrief(repoFullName, { llmProvider });
  const brief = briefResponse?.summary || {};
  const roadmapResponse = await requestRoadmapFromBrief(repoFullName, brief, { llmProvider });

  const roadmap = roadmapResponse && typeof roadmapResponse === 'object'
    ? roadmapResponse
    : { roadmap: roadmapResponse?.roadmap || {} };
  const summary = {
    ...(brief && typeof brief === 'object' ? brief : {}),
    ...(roadmap && typeof roadmap === 'object' ? roadmap : {})
  };

  return {
    health_report: briefResponse?.health_report || briefResponse?.health || null,
    health: briefResponse?.health || briefResponse?.health_report || null,
    summary
  };
}

async function requestProjectBrief(repoFullName, options = {}) {
  if (!config.ai.baseUrl) throw new Error('AI server base URL not configured');
  const baseUrl = config.ai.baseUrl.replace(/\/$/, '');
  const llmProvider = (options.llmProvider || config.ai.llmProvider || 'groq').toLowerCase();
  const timeoutMs = config.ai.repoAnalysisTimeoutMs;
  return postJson(
    `${baseUrl}/analyze-repository-brief`,
    {
      repo_url: `https://github.com/${repoFullName}.git`,
      llm_provider: llmProvider
    },
    timeoutMs
  );
}

async function requestRoadmapFromBrief(repoFullName, projectBrief, options = {}) {
  if (!config.ai.baseUrl) throw new Error('AI server base URL not configured');
  const baseUrl = config.ai.baseUrl.replace(/\/$/, '');
  const llmProvider = (options.llmProvider || config.ai.llmProvider || 'groq').toLowerCase();
  const timeoutMs = config.ai.repoAnalysisTimeoutMs;
  return postJson(
    `${baseUrl}/analyze-roadmap`,
    {
      repo_url: `https://github.com/${repoFullName}.git`,
      llm_provider: llmProvider,
      project_brief: projectBrief
    },
    timeoutMs
  );
}

// Analyze a contribution diff and produce structured output.
async function analyzeContributionDiff({ diff, previousSummary, projectTitle, llmProvider }) {
  if (!config.ai.baseUrl) throw new Error('AI server base URL not configured');
  const url = `${config.ai.baseUrl.replace(/\/$/,'')}/analyze-diff`;
  
  // Truncate very large diffs to prevent LLM timeouts
  const MAX_DIFF_CHARS = 25000;
  let truncatedDiff = diff;
  if (diff.length > MAX_DIFF_CHARS) {
    truncatedDiff = diff.substring(0, MAX_DIFF_CHARS) + 
      `\n\n... (diff truncated, ${diff.length - MAX_DIFF_CHARS} characters omitted for AI analysis)`;
  }
  
  const selectedProvider = (llmProvider || config.ai.llmProvider || 'groq').toLowerCase();
  const payload = {
    diff: truncatedDiff,
    previous_summary: previousSummary,
    project_title: projectTitle,
    llm_provider: selectedProvider
  };
  const controller = new AbortController();
  const timeoutMs = config.ai.diffAnalysisTimeoutMs;
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': config.ai.apiKey || ''
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
    clearTimeout(timeoutId);
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`AI diff server error ${res.status}: ${body}`);
    }
    const data = await res.json();
    return {
      contributionSummary: data.contribution_summary || data.contributionSummary || data.summary || '',
      updatedProjectSummary: data.updated_project_summary || data.updatedProjectSummary || previousSummary,
      nextSteps: data.next_steps || data.nextSteps || null,
      changeWalkthrough: data.change_walkthrough || data.changeWalkthrough || null,
      raw: data
    };
  } catch (err) {
    clearTimeout(timeoutId);
    if (err.name === 'AbortError') {
      const seconds = Math.round(timeoutMs / 1000);
      throw new Error(`AI diff analysis timed out after ${seconds} seconds. The changes may be too large to analyze.`);
    }
    throw err;
  }
}

module.exports = {
  requestAnalysis,
  requestProjectBrief,
  requestRoadmapFromBrief,
  requestStagedAnalysis,
  analyzeContributionDiff
};
