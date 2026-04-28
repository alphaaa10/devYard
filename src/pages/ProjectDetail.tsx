import React, { useState, useEffect, useCallback } from "react";
import KineticText from "../components/KineticText";
import CodebaseCityMap from "../components/CodebaseCityMap";
import { useParams } from "react-router-dom";
import {
  Calendar,
  Users,
  ExternalLink,
  Code,
  Clock,
  MessageSquare,
  Plus,
  Send,
  TrendingUp,
  Target,
  FileText,
  CheckCircle,
  AlertCircle,
  Zap,
  FileArchive,
  Upload,
} from "lucide-react";

// Types for AI insights and health report data coming from backend
interface AIInsights {
  project_name?: string;
  elevator_pitch?: string;
  pitch?: string;
  problem_solved?: string;
  tech_stack?: string[];
  current_status?: string;
  core_modules?: string[];
  bottlenecks?: string[];
  current_gaps?: string[];
  what_it_should_do_next?: string[];
  roadmap?: {
    short_term?: string[];
    mid_term?: string[];
    long_term?: string[];
  };
  future_scope?: string[];
  vision?: string;
  contribution_friendliness?: number | { score?: number; rationale?: string };
  suggested_roadmap?: string[];
  repo_walkthrough?: string[];
}

interface HealthReport {
  readme_is_present?: boolean;
  build_successful?: boolean;
  tests_found_and_passed?: boolean;
}

interface AnalysedDiffAI {
  contributionSummary?: string;
  updatedProjectSummary?: string;
  nextSteps?: string[];
  change_walkthrough?: string[];
  error?: string;
}

interface AnalysedDiffData {
  baseCommit?: string;
  headCommit?: string;
  diff?: string;
  ai?: AnalysedDiffAI;
  note?: string;
}

interface Project {
  id: string;
  title: string;
  description: string;
  category: string;
  languages: string | string[];
  reasonHalted: string;
  originalRepoUrl?: string;
  s3ObjectUrl?: string;
  links?: {
    documentation?: string;
    demo?: string;
  };
  collaboratorEmails?: string[];
  contributors?: Array<{ name: string; role: string; joinedAt?: string }>;
  feedback?: Array<{ text: string; user: string; createdAt: string }>;
  timeline?: Array<{ milestone: string; date: string; contributor: string }>;
  createdAt: string;
  updatedAt?: string;
  status?: string;
}

interface ContributionTimelineItem {
  id: string;
  createdAt: string;
  contributorUserId?: string;
  aiContributionSummary?: string;
  aiNextSteps?: string;
  baseCommit?: string;
  headCommit?: string;
}

interface HealthTimelineItem {
  id: string;
  createdAt: string;
  health?: {
    readme_is_present?: boolean;
    build_successful?: boolean;
    tests_found_and_passed?: boolean;
  } | null;
}

const ProjectDetail = () => {
  const { id } = useParams<{ id: string }>();
  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState("overview");
  const [feedbackText, setFeedbackText] = useState("");
  const [contributorName, setContributorName] = useState("");
  const [showAdoptModal, setShowAdoptModal] = useState(false);
  const [aiInsights, setAiInsights] = useState<AIInsights | null>(null);
  const [healthReport, setHealthReport] = useState<HealthReport | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState<string | null>(null);
  const [analysedDiff, setAnalysedDiff] = useState<AnalysedDiffData | null>(null);
  const [analysedDiffLoading, setAnalysedDiffLoading] = useState(false);
  const [analysedDiffRequested, setAnalysedDiffRequested] = useState(false);
  const [analysedDiffError, setAnalysedDiffError] = useState<string | null>(
    null
  );
  type FeedbackItem = { text: string; user: string; createdAt: string };
  const [localFeedback, setLocalFeedback] = useState<FeedbackItem[]>([]);
  // Streaming helpers state
  const [streamingSummary, setStreamingSummary] = useState('');
  const [streamStatus, setStreamStatus] = useState<string | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [contributionTimeline, setContributionTimeline] = useState<ContributionTimelineItem[]>([]);
  const [healthTimeline, setHealthTimeline] = useState<HealthTimelineItem[]>([]);
  const [latestFeatureSummary, setLatestFeatureSummary] = useState<string | null>(null);
  (window as any).startStreamingReanalysis = () => {
    if (!id || streaming) return;
    setStreaming(true);
    setStreamingSummary('');
    setStreamStatus('Starting');
    const es = new EventSource(`/api/projects/${id}/stream/reanalyze`);
    es.addEventListener('status', (e: MessageEvent) => { try { const d = JSON.parse(e.data); setStreamStatus(d.phase || 'Working'); } catch { } });
    es.addEventListener('summary-chunk', (e: MessageEvent) => { try { const d = JSON.parse(e.data); if (d.text) setStreamingSummary((prev: string) => prev + d.text); } catch { } });
    es.addEventListener('complete', () => { setStreamStatus('Complete'); setStreaming(false); es.close(); });
    es.addEventListener('error', () => { setStreamStatus('Error'); setStreaming(false); es.close(); });
  };

  // Helper: extract a YouTube embed URL from common YouTube link formats
  const getYouTubeEmbedUrl = (rawUrl?: string | null): string | null => {
    if (!rawUrl) return null;
    try {
      const url = new URL(rawUrl);
      let id: string | null = null;
      const host = url.hostname.toLowerCase();
      if (host.includes("youtu.be")) {
        // https://youtu.be/<id>
        id = url.pathname.replace("/", "").split("/")[0] || null;
      } else if (host.includes("youtube.com")) {
        // https://www.youtube.com/watch?v=<id>
        if (url.pathname === "/watch") {
          id = url.searchParams.get("v");
        }
        // https://www.youtube.com/embed/<id>
        if (!id && url.pathname.startsWith("/embed/")) {
          id = url.pathname.split("/embed/")[1]?.split("/")[0] || null;
        }
        // https://www.youtube.com/shorts/<id>
        if (!id && url.pathname.startsWith("/shorts/")) {
          id = url.pathname.split("/shorts/")[1]?.split("/")[0] || null;
        }
      }
      return id ? `https://www.youtube.com/embed/${id}` : null;
    } catch {
      return null;
    }
  };

  const parseAIInsights = (value: unknown): AIInsights | null => {
    if (!value) return null;
    if (typeof value === "object") return value as AIInsights;
    if (typeof value === "string") {
      const clean = value
        .replace(/^```(json)?/i, "")
        .replace(/```$/i, "")
        .trim();
      try {
        return JSON.parse(clean) as AIInsights;
      } catch {
        return null;
      }
    }
    return null;
  };

  const fetchProject = useCallback(async () => {
    if (!id) return;
    try {
      const res = await fetch(
        `/api/projects/${id}`,
        {
          headers: {
            Accept: "application/json",
          },
        }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const normalized: Project = {
        id: data.id || data._id || id,
        title:
          data.title ||
          data.name ||
          data.metadata?.title ||
          "Untitled Project",
        description: data.description || data.metadata?.description || "",
        category: data.category || data.metadata?.category || "Other",
        languages:
          data.languages ?? data.language ?? data.metadata?.languages ?? "[]",
        reasonHalted:
          data.reasonHalted ||
          data.reason ||
          data.metadata?.reasonHalted ||
          "Other",
        originalRepoUrl: data.originalRepoUrl || data.repoUrl,
        s3ObjectUrl:
          data.s3ObjectUrl || data.s3Url || data.metadata?.projectFileUrl,
        links: data.links || {
          documentation:
            data.documentationUrl || data.metadata?.documentation,
          demo: data.demoUrl || data.metadata?.demo,
        },
        collaboratorEmails: data.collaboratorEmails,
        contributors: data.contributors,
        feedback: data.feedback,
        timeline: data.timeline,
        createdAt: data.createdAt || new Date().toISOString(),
        updatedAt: data.updatedAt,
        status: data.status || "Active",
      };

      const health: HealthReport | null =
        data.report?.health_report ||
        data.health_report ||
        data.healthReport ||
        null;
      const aiCandidateList = [
        data.report?.summary,
        data.summary,
        data.ai_summary,
        data.aiSummary,
        data.ai_insights,
        data.aiInsights,
      ];
      const ai = aiCandidateList.map(parseAIInsights).find(Boolean) || null;
      if (health) setHealthReport(health);
      if (ai) setAiInsights(ai);
      setAiError(!ai ? "Failed to parse AI summary." : null);

      setProject(normalized);
    } catch (err) {
      console.error("Error fetching project:", err);
      setProject(null);
    } finally {
      setLoading(false);
    }
  }, [id]);

  const fetchTimelines = useCallback(async () => {
    if (!id) return;
    try {
      const [contribRes, healthRes] = await Promise.all([
        fetch(`/api/projects/${id}/contributions/timeline`, { headers: { Accept: "application/json" } }),
        fetch(`/api/projects/${id}/health/timeline`, { headers: { Accept: "application/json" } }),
      ]);

      if (contribRes.ok) {
        const contribData = await contribRes.json();
        const timeline = Array.isArray(contribData?.timeline) ? contribData.timeline : [];
        setContributionTimeline(timeline);
        if (timeline.length > 0 && timeline[0].aiContributionSummary) {
          setLatestFeatureSummary(timeline[0].aiContributionSummary);
        }
      }

      if (healthRes.ok) {
        const healthData = await healthRes.json();
        setHealthTimeline(Array.isArray(healthData?.timeline) ? healthData.timeline : []);
      }
    } catch (e) {
      console.error("Failed to fetch timelines:", e);
    }
  }, [id]);

  useEffect(() => {
    fetchProject();
    fetchTimelines();
  }, [fetchProject, fetchTimelines]);

  // Fetch Analysed Diff when the tab is activated
  useEffect(() => {
    setAnalysedDiff(null);
    setAnalysedDiffError(null);
    setAnalysedDiffRequested(false);
  }, [id]);

  useEffect(() => {
    const fetchAnalysedDiff = async () => {
      if (!id) return;
      if (analysedDiff || analysedDiffLoading || analysedDiffRequested) return; // cache and prevent repeat retries
      setAnalysedDiffLoading(true);
      setAnalysedDiffError(null);
      setAnalysedDiffRequested(true);
      try {
        // Try several likely endpoints, use the first that succeeds
        // const candidates = [
        //   `/api/projects/${id}/analysed-diff`,
        //   `/api/projects/${id}/analysis/diff`,
        //   `/api/projects/${id}/contributions/diff`,
        // ];
        let success = false;
        // for (const url of candidates) {
        try {
          const res = await fetch(
            `/api/projects/${id}/contributions/analyze-diff`,
            {
              headers: {
                Accept: "application/json",
              },
            }
          );
          if (!res.ok) {
            let detail = "";
            try {
              const errData = await res.json();
              detail = errData?.detail || errData?.error || "";
            } catch {
              // Ignore parse issues; we still throw below with status
            }
            throw new Error(
              `HTTP ${res.status}${detail ? `: ${detail}` : ""}`
            );
          }
          const ct = res.headers.get("content-type") || "";
          const data = ct.includes("application/json")
            ? await res.json()
            : await res.text();
          // If data is a string, wrap it in an object
          if (typeof data === 'string') {
            setAnalysedDiff({ diff: data });
          } else {
            const ai = (data as AnalysedDiffData)?.ai as
              | (AnalysedDiffAI & { changeWalkthrough?: string[]; contribution_summary?: string; updated_project_summary?: string; next_steps?: string[] })
              | undefined;
            const normalized = {
              ...(data as AnalysedDiffData),
              ai: ai
                ? {
                  contributionSummary: ai.contributionSummary || ai.contribution_summary,
                  updatedProjectSummary: ai.updatedProjectSummary || ai.updated_project_summary,
                  nextSteps: ai.nextSteps || ai.next_steps,
                  change_walkthrough: ai.change_walkthrough || ai.changeWalkthrough,
                  error: ai.error,
                }
                : undefined,
            } as AnalysedDiffData;
            setAnalysedDiff(normalized);
          }
          success = true;
          // break;
        } catch {
          // try next
        }
        // }
        if (!success) {
          throw new Error("No analysed diff endpoint responded successfully");
        }
      } catch (err: unknown) {
        console.error("Failed to fetch analysed diff:", err);
        const message =
          err instanceof Error ? err.message : "Failed to load analysed diff";
        setAnalysedDiffError(message);
      } finally {
        setAnalysedDiffLoading(false);
      }
    };

    if (activeTab === "analysed-diff") {
      fetchAnalysedDiff();
    }
  }, [activeTab, id, analysedDiff, analysedDiffLoading, analysedDiffRequested]);

  const handleFeedbackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!feedbackText.trim()) return;
    // Optimistically add to local feedback so it reflects immediately
    const item: FeedbackItem = {
      text: feedbackText.trim(),
      user: "You",
      createdAt: new Date().toISOString(),
    };
    setLocalFeedback((prev) => [item, ...prev]);
    setFeedbackText("");
    // Optionally, send to backend here if an endpoint exists
  };

  const handleAdoptProject = () => {
    if (!contributorName.trim()) return;
    console.log("Adopting project with contributor:", contributorName);
    setContributorName("");
    setShowAdoptModal(false);
  };

  const getLanguagesArray = (langs: string | string[] | undefined) => {
    if (!langs) return [] as string[];
    if (Array.isArray(langs)) return langs as string[];
    try {
      const parsed = JSON.parse(langs);
      return Array.isArray(parsed) ? parsed : [String(langs)];
    } catch {
      return [String(langs)];
    }
  };

  const formatDate = (dateString: string) =>
    new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    });

  const getChangedFiles = (diffText?: string): string[] => {
    if (!diffText) return [];
    const files = new Set<string>();
    const lines = diffText.split("\n");
    for (const line of lines) {
      if (!line.startsWith("diff --git ")) continue;
      const parts = line.split(" ");
      const pathPart = parts[2] || "";
      const normalized = pathPart.replace(/^a\//, "").trim();
      if (normalized) files.add(normalized);
    }
    return Array.from(files);
  };

  const explainFileChange = (filePath: string): string => {
    const lower = filePath.toLowerCase();
    if (lower.endsWith(".tsx") || lower.endsWith(".jsx")) {
      return "UI layer update: likely affects screens, components, or user interactions.";
    }
    if (lower.endsWith(".ts") || lower.endsWith(".js")) {
      return "Application logic update: likely changes behavior, API handling, or workflow rules.";
    }
    if (lower.endsWith(".py")) {
      return "Python service update: likely affects analysis logic, scripts, or backend processing.";
    }
    if (lower.endsWith(".json") || lower.endsWith(".yaml") || lower.endsWith(".yml")) {
      return "Configuration update: likely changes runtime settings, dependencies, or build behavior.";
    }
    if (lower.endsWith(".md")) {
      return "Documentation update: improves project understanding and onboarding guidance.";
    }
    return "Codebase update: review this file to understand specific implementation changes.";
  };

  const getCategoryColor = (category: string) => {
    const colors = {
      "Web Development": "glass0/20 text-blue-300",
      "Mobile App": "glass0/20 text-purple-300",
      "Machine Learning": "bg-emerald-500/20 text-emerald-300",
      IoT: "bg-orange-500/20 text-orange-300",
      "Game Development": "bg-pink-500/20 text-pink-300",
      Blockchain: "bg-indigo-500/20 text-indigo-300",
      DevOps: "bg-red-500/20 text-red-300",
      "Data Science": "bg-teal-500/20 text-teal-300",
      Other: "bg-white/10 text-white/60",
    } as const;
    return colors[category as keyof typeof colors] || colors.Other;
  };

  // Downloads via proxied endpoint to handle redirects/file response
  const handleSecureDownload = () => {
    if (!id) return;
    const endpoint = `/api/projects/${id}/contributions/download`;
    const a = document.createElement("a");
    a.href = endpoint;
    a.target = "_blank";
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // Upload (ZIP) — Drag and Drop + Button
  const validateZip = (file: File) => {
    if (!file.name.toLowerCase().endsWith(".zip")) {
      alert("Please select a ZIP file");
      return false;
    }
    if (file.size > 100 * 1024 * 1024) {
      alert("File size must be less than 100MB");
      return false;
    }
    return true;
  };

  const onFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && validateZip(file)) {
      setSelectedFile(file);
      setUploadMessage(null);
    }
  };

  const onDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file && validateZip(file)) {
      setSelectedFile(file);
      setUploadMessage(null);
    }
  };

  const onDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const onDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const uploadZipToS3 = async (
    file: File
  ): Promise<{ url: string; key: string } | null> => {
    try {
      setIsUploading(true);
      setUploadMessage(null);
      const form = new FormData();
      form.append("projectFile", file);
      const res = await fetch(
        `/api/projects/${id}/contributions/upload`,
        {
          method: "POST",
          body: form,
        }
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const contribution = data?.contribution;
      if (contribution) {
        setUploadMessage("Upload successful. Diff analysis generated.");
        setLatestFeatureSummary(contribution.aiContributionSummary || null);
        setAnalysedDiff({
          baseCommit: contribution.baseCommit,
          headCommit: contribution.headCommit,
          diff: contribution.diffTruncated,
          ai: {
            contributionSummary: contribution.aiContributionSummary,
            updatedProjectSummary: contribution.aiUpdatedProjectSummary,
            nextSteps: contribution.aiNextSteps
              ? String(contribution.aiNextSteps).split("\n").filter(Boolean)
              : [],
          },
        });
        setAnalysedDiffError(null);
        setAnalysedDiffRequested(true);
        await fetchProject();
        await fetchTimelines();
        setActiveTab("analysed-diff");
        return null;
      }
      setUploadMessage("Upload finished but contribution analysis was not returned.");
      return null;
    } catch (err) {
      console.error("Upload failed", err);
      setUploadMessage("Upload failed. Please try again.");
      return null;
    } finally {
      setIsUploading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white/30"></div>
      </div>
    );
  }

  if (!project) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-2xl font-heading text-white/80 mb-2">
            Project not found
          </h2>
          <p className="text-white/40">
            The project you're looking for doesn't exist.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background pt-24 pb-8 relative">
      <KineticText text={`PROJECTS / ${project.title}`} />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* Header */}
        <div className="glass rounded-2xl p-8 mb-8">
          <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-6">
            <div className="flex-1">
              <div className="flex items-center gap-3 mb-4">
                <span
                  className={`px-3 py-1 rounded-pill text-[10px] uppercase tracking-wider font-medium ${getCategoryColor(
                    project.category
                  )}`}
                >
                  {project.category}
                </span>
                <span className="px-3 py-1 bg-emerald-500/20 text-emerald-300 rounded-pill text-[10px] uppercase tracking-wider font-medium">
                  {project.status || "Active"}
                </span>
              </div>

              <h1 className="text-3xl font-heading text-white mb-4">
                {project.title}
              </h1>

              <div className="flex flex-wrap gap-6 text-sm text-white/40 mb-4">
                <div className="flex items-center">
                  <Calendar className="h-4 w-4 mr-2" />
                  Created {formatDate(project.createdAt)}
                </div>
                <div className="flex items-center">
                  <Users className="h-4 w-4 mr-2" />
                  {project.collaboratorEmails?.length ??
                    project.contributors?.length ??
                    0}{" "}
                  contributor
                  {(project.collaboratorEmails?.length ??
                    project.contributors?.length ??
                    0) !== 1
                    ? "s"
                    : ""}
                </div>
                <div className="flex items-center">
                  <Clock className="h-4 w-4 mr-2" />
                  Halted: {project.reasonHalted}
                </div>
              </div>

              {/* YouTube Demo Embed (if a YouTube link was provided as demo) */}
              {(() => {
                const demoUrl = project.links?.demo;
                const yt = getYouTubeEmbedUrl(demoUrl || null);
                // Optional: simple fallback for direct video links
                const isDirectVideo =
                  !!demoUrl && /\.(mp4|webm|ogg)(\?.*)?$/i.test(demoUrl);
                if (yt) {
                  return (
                    <div className="mb-6">
                      <div className="relative w-full max-w-3xl px-10 mx-auto pb-[56.25%] overflow-hidden border border-white/10 rounded-xl" >
                        <iframe
                          title="Project demo video"
                          src={yt}
                          className="absolute inset-0 w-full h-full"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                          allowFullScreen
                        />
                      </div>
                    </div>
                  );
                }
                if (isDirectVideo) {
                  return (
                    <div className="mb-6">
                      <div className="w-full max-w-xl mx-auto border border-white/10 rounded-xl overflow-hidden">
                        <video className="w-full" src={demoUrl!} controls />
                      </div>
                    </div>
                  );
                }
                return null;
              })()}

              <div className="flex flex-wrap gap-2 mb-6">
                {getLanguagesArray(project.languages).map((language, index) => (
                  <span
                    key={index}
                    className="px-3 py-1 bg-white/5 text-white/50 text-xs rounded-pill"
                  >
                    {language}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-4">
              {/* Project Links (removed direct download as requested) */}
              <div className="flex gap-3">
                {project.links?.demo && (
                  <a
                    href={project.links.demo}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 px-4 py-2 glass glass-hover rounded-pill text-white/70 hover:text-white transition-all"
                  >
                    <ExternalLink className="h-4 w-4" />
                    Demo
                  </a>
                )}
                {project.links?.documentation && (
                  <a
                    href={project.links.documentation}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 px-4 py-2 glass glass-hover rounded-pill text-white/70 hover:text-white transition-all"
                  >
                    <Code className="h-4 w-4" />
                    Docs
                  </a>
                )}
              </div>

              {/* Adopt Project Button */}
              <button
                onClick={() => setShowAdoptModal(true)}
                className="flex items-center justify-center gap-2 px-6 py-3 glass0/20 text-purple-300 border border-purple-500/30 rounded-pill hover:glass0/30 transition-all font-medium"
              >
                <Plus className="h-5 w-5" />
                Adopt Project
              </button>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="glass rounded-2xl mb-8">
          <div className="border-b border-white/5">
            <nav className="flex space-x-8 px-8 overflow-x-auto">
              {[
                { id: "overview", label: "Overview", icon: FileText },
                { id: "ai-insights", label: "AI Insights", icon: Zap },
                { id: "walkthrough", label: "Walkthrough", icon: Code },
                { id: "analysed-diff", label: "Analysed Diff", icon: Target },
                { id: "timeline", label: "Timeline", icon: TrendingUp },
                { id: "health-history", label: "Health History", icon: TrendingUp },
                { id: "feedback", label: "Feedback", icon: MessageSquare },
                { id: "contributors", label: "Contributors", icon: Users },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 py-4 px-2 border-b-2 font-medium text-sm transition-colors whitespace-nowrap ${activeTab === tab.id
                      ? "border-purple-400 text-white"
                      : "border-transparent text-white/40 hover:text-white/70 hover:border-white/20"
                    }`}
                >
                  <tab.icon className="h-4 w-4" />
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>

          <div className="p-8">
            {/* Overview Tab */}
            {activeTab === "overview" && (
              <div className="space-y-8">
                <div>
                  <h3 className="text-xl font-heading text-white mb-4">
                    Project Description
                  </h3>
                  <div className="max-w-none">
                    {project.description.split("\n").map((paragraph, index) => (
                      <p
                        key={index}
                        className="mb-4 text-white/50 leading-relaxed"
                      >
                        {paragraph}
                      </p>
                    ))}
                  </div>
                </div>

                {(project.contributors?.length ||
                  project.collaboratorEmails?.length) && (
                    <div>
                      <h3 className="text-xl font-heading text-white mb-4">
                        Contributors
                      </h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {project.contributors?.map((contributor, index) => (
                          <div
                            key={index}
                            className="flex items-center gap-4 p-4 glass rounded-lg"
                          >
                            <div className="w-12 h-12 bg-white/5 rounded-full flex items-center justify-center">
                              <Users className="h-6 w-6 text-white/60" />
                            </div>
                            <div>
                              <div className="font-medium text-white">
                                {contributor.name}
                              </div>
                              <div className="text-sm text-white/40">
                                {contributor.role}
                              </div>
                              {contributor.joinedAt && (
                                <div className="text-xs text-white/30">
                                  Joined {formatDate(contributor.joinedAt)}
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                        {!project.contributors?.length &&
                          project.collaboratorEmails?.map((email, idx) => (
                            <div
                              key={idx}
                              className="flex items-center gap-4 p-4 glass rounded-lg"
                            >
                              <div className="w-12 h-12 bg-white/5 rounded-full flex items-center justify-center">
                                <Users className="h-6 w-6 text-white/60" />
                              </div>
                              <div>
                                <div className="font-medium text-white">
                                  {email}
                                </div>
                                <div className="text-sm text-white/40">
                                  Collaborator
                                </div>
                              </div>
                            </div>
                          ))}
                      </div>
                    </div>
                  )}
              </div>
            )}

            {/* AI Insights Tab */}
            {activeTab === "ai-insights" && (
              <div className="space-y-8">
                {/* AI Project Health Report */}
                <div className="glass rounded-2xl p-6">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 bg-white/5 rounded-xl flex items-center justify-center">
                      <TrendingUp className="h-6 w-6 text-white/60" />
                    </div>
                    <h3 className="text-xl font-heading text-white">
                      AI Project Health Report
                    </h3>
                  </div>
                  <div className="flex gap-4 mb-4 items-center">
                    <button
                      onClick={() => (window as any).startStreamingReanalysis?.()}
                      className="px-4 py-2 text-sm rounded-pill glass glass-hover text-white/70"
                    >Re-Analyze (Stream)</button>
                    {streamStatus && <span className="text-xs text-white/40">{streamStatus}</span>}
                  </div>
                  {streamingSummary && (
                    <div className="mb-4 p-3 glass rounded-xl text-xs font-mono whitespace-pre-wrap max-h-48 overflow-auto text-white/60">
                      {streamingSummary}
                    </div>
                  )}
                  {healthReport ? (
                    <div className="glass rounded-lg p-4">
                      <h4 className="font-medium text-white mb-3">
                        Repository Health
                      </h4>
                      <ul className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <li className="flex items-center gap-2 p-3 rounded-lg border border-white/5">
                          {healthReport.readme_is_present ? (
                            <CheckCircle className="h-4 w-4 text-green-500" />
                          ) : (
                            <AlertCircle className="h-4 w-4 text-yellow-500" />
                          )}
                          <span className="text-sm text-white/50">
                            README present
                          </span>
                        </li>
                        <li className="flex items-center gap-2 p-3 rounded-lg border border-white/5">
                          {healthReport.build_successful ? (
                            <CheckCircle className="h-4 w-4 text-green-500" />
                          ) : (
                            <AlertCircle className="h-4 w-4 text-yellow-500" />
                          )}
                          <span className="text-sm text-white/50">
                            Build successful
                          </span>
                        </li>
                        <li className="flex items-center gap-2 p-3 rounded-lg border border-white/5">
                          {healthReport.tests_found_and_passed ? (
                            <CheckCircle className="h-4 w-4 text-green-500" />
                          ) : (
                            <AlertCircle className="h-4 w-4 text-yellow-500" />
                          )}
                          <span className="text-sm text-white/50">
                            Tests passed
                          </span>
                        </li>
                      </ul>
                    </div>
                  ) : (
                    <div className="text-sm text-white/40 italic">
                      No health report data available.
                    </div>
                  )}

                  {aiError && (
                    <div className="mt-4 text-sm text-amber-300 glass border border-amber-500/20 rounded p-3">
                      {aiError}
                    </div>
                  )}

                </div>

                {/* Next Steps Roadmap */}
                <div className="glass rounded-lg p-6">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 bg-white/5 rounded-lg flex items-center justify-center">
                      <Target className="h-6 w-6 text-white/60" />
                    </div>
                    <h3 className="text-xl font-semibold text-white">
                      Next Steps Roadmap
                    </h3>
                  </div>

                  {aiInsights?.suggested_roadmap?.length ? (
                    <div className="space-y-4">
                      {aiInsights.suggested_roadmap.map((task, index) => (
                        <div
                          key={index}
                          className="flex items-center justify-between p-4 glass rounded-lg"
                        >
                          <div className="flex items-center gap-4">
                            <span className="px-2 py-1 rounded-full text-xs font-medium bg-white/5 text-blue-300">
                              Step {index + 1}
                            </span>
                            <span className="text-white">{task}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-sm text-white/40 italic">
                      No AI roadmap suggestions available.
                    </div>
                  )}
                </div>

                {/* Pitch Deck Generator */}
                <div className="glass rounded-lg p-6">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-10 h-10 bg-white/5 rounded-lg flex items-center justify-center">
                      <FileText className="h-6 w-6 text-purple-300" />
                    </div>
                    <h3 className="text-xl font-semibold text-white">
                      AI-Generated Pitch Deck
                    </h3>
                  </div>

                  <div className="glass rounded-lg p-4 space-y-4">
                    {aiInsights?.pitch && (
                      <div>
                        <h4 className="font-medium text-white mb-2">
                          Pitch
                        </h4>
                        <p className="text-white/50">{aiInsights.pitch}</p>
                      </div>
                    )}
                    {aiInsights?.elevator_pitch && (
                      <div>
                        <h4 className="font-medium text-white mb-2">
                          Elevator Pitch
                        </h4>
                        <p className="text-white/50">{aiInsights.elevator_pitch}</p>
                      </div>
                    )}
                    {aiInsights?.problem_solved && (
                      <div>
                        <h4 className="font-medium text-white mb-2">
                          Problem Solved
                        </h4>
                        <p className="text-white/50">
                          {aiInsights.problem_solved}
                        </p>
                      </div>
                    )}
                    {(aiInsights?.tech_stack?.length ?? 0) > 0 && (
                      <div>
                        <h4 className="font-medium text-white mb-2">
                          Tech Stack
                        </h4>
                        <div className="flex flex-wrap gap-2">
                          {aiInsights!.tech_stack!.map((t, i) => (
                            <span
                              key={i}
                              className="px-3 py-1 bg-gray-100 text-white/50 text-sm rounded-full"
                            >
                              {t}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    {aiInsights?.current_status && (
                      <div>
                        <h4 className="font-medium text-white mb-2">
                          Current Status
                        </h4>
                        <p className="text-white/50">
                          {aiInsights.current_status}
                        </p>
                      </div>
                    )}
                    {aiInsights?.bottlenecks && aiInsights.bottlenecks.length > 0 && (
                      <div>
                        <h4 className="font-medium text-white mb-2">Bottlenecks</h4>
                        <ul className="list-disc list-inside space-y-1 text-white/50">
                          {aiInsights.bottlenecks.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {aiInsights?.current_gaps && aiInsights.current_gaps.length > 0 && (
                      <div>
                        <h4 className="font-medium text-white mb-2">Current Gaps</h4>
                        <ul className="list-disc list-inside space-y-1 text-white/50">
                          {aiInsights.current_gaps.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {aiInsights?.what_it_should_do_next && aiInsights.what_it_should_do_next.length > 0 && (
                      <div>
                        <h4 className="font-medium text-white mb-2">What It Should Do Next</h4>
                        <ul className="list-disc list-inside space-y-1 text-white/50">
                          {aiInsights.what_it_should_do_next.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {aiInsights?.roadmap && (
                      <div>
                        <h4 className="font-medium text-white mb-2">Roadmap</h4>
                        <div className="space-y-2 text-sm text-white/50">
                          {(aiInsights.roadmap.short_term?.length ?? 0) > 0 && (
                            <div>
                              <span className="font-semibold">Short term:</span> {aiInsights.roadmap.short_term?.join('; ')}
                            </div>
                          )}
                          {(aiInsights.roadmap.mid_term?.length ?? 0) > 0 && (
                            <div>
                              <span className="font-semibold">Mid term:</span> {aiInsights.roadmap.mid_term?.join('; ')}
                            </div>
                          )}
                          {(aiInsights.roadmap.long_term?.length ?? 0) > 0 && (
                            <div>
                              <span className="font-semibold">Long term:</span> {aiInsights.roadmap.long_term?.join('; ')}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                    {aiInsights?.future_scope && aiInsights.future_scope.length > 0 && (
                      <div>
                        <h4 className="font-medium text-white mb-2">Future Scope</h4>
                        <ul className="list-disc list-inside space-y-1 text-white/50">
                          {aiInsights.future_scope.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {aiInsights?.vision && (
                      <div>
                        <h4 className="font-medium text-white mb-2">Vision</h4>
                        <p className="text-white/50">{aiInsights.vision}</p>
                      </div>
                    )}
                    {(typeof aiInsights?.contribution_friendliness ===
                      "number" ||
                      (typeof aiInsights?.contribution_friendliness === "object" &&
                        aiInsights.contribution_friendliness !== null)) && (
                        <div>
                          <h4 className="font-medium text-white mb-2">
                            Contribution Friendliness
                          </h4>
                          <div className="text-sm text-white/50">
                            Score: {typeof aiInsights.contribution_friendliness === 'number'
                              ? aiInsights.contribution_friendliness
                              : aiInsights.contribution_friendliness?.score}/10
                            {typeof aiInsights.contribution_friendliness === 'object' && aiInsights.contribution_friendliness?.rationale
                              ? ` - ${aiInsights.contribution_friendliness.rationale}`
                              : ''}
                          </div>
                        </div>
                      )}
                    {!aiInsights && (
                      <div className="text-sm text-white/40 italic">
                        No AI summary available.
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {/* Walkthrough Tab */}
            {activeTab === "walkthrough" && (
              <div className="space-y-6">
                <div className="glass border border-purple-500/20 rounded-lg p-5 bg-gradient-to-r from-purple-500/10 to-blue-500/10">
                  <h3 className="text-xl font-semibold text-white mb-2">
                    Quick Repo Walkthrough
                  </h3>
                  <p className="text-sm text-white/50">
                    Built for new contributors: this section explains where to start, what the project does, and what changed recently.
                  </p>
                </div>

                {/* ── Codebase City Map ── */}
                <div className="glass border border-white/10 rounded-lg p-5">
                  <h4 className="font-semibold text-white mb-3 flex items-center gap-2">
                    <svg className="w-5 h-5 text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                        d="M2.25 21h19.5m-18-18v18m10.5-18v18m6-13.5V21M6.75 6.75h.75m-.75 3h.75m-.75 3h.75m3-6h.75m-.75 3h.75m-.75 3h.75M6.75 21v-3.375c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21M3 3h12m-.75 4.5H21m-3.75 7.5h.008v.008h-.008v-.008zm0 3h.008v.008h-.008v-.008z" />
                    </svg>
                    Codebase City Map
                  </h4>
                  <p className="text-xs text-white/40 mb-4">
                    An interactive visualization of the project's architecture. Buildings = files, roads = imports, districts = folders.
                  </p>
                  <CodebaseCityMap projectId={id!} />
                </div>

                <div className="glass border border-white/10 rounded-lg p-5">
                  <h4 className="font-semibold text-white mb-3">What This Project Is</h4>
                  <ul className="space-y-2 text-sm text-white/50 list-disc list-inside">
                    {aiInsights?.pitch && <li>{aiInsights.pitch}</li>}
                    {aiInsights?.problem_solved && <li>{aiInsights.problem_solved}</li>}
                    {!aiInsights?.pitch && !aiInsights?.problem_solved && (
                      <li>AI project summary is not available yet. Run AI analysis from the AI Insights tab.</li>
                    )}
                  </ul>
                </div>

                <div className="glass border border-white/10 rounded-lg p-5">
                  <h4 className="font-semibold text-white mb-3">How To Navigate This Repo</h4>
                  {aiInsights?.repo_walkthrough && aiInsights.repo_walkthrough.length > 0 ? (
                    <ul className="space-y-2 text-sm text-white/50 list-disc list-inside">
                      {aiInsights.repo_walkthrough.map((step, idx) => (
                        <li key={idx}>{step}</li>
                      ))}
                    </ul>
                  ) : (
                    <ul className="space-y-2 text-sm text-white/50 list-disc list-inside">
                      <li>Start with README and setup instructions.</li>
                      <li>Find app entrypoint and follow request/data flow.</li>
                      <li>Inspect config and environment dependencies before running.</li>
                      <li>Use AI Insights roadmap as onboarding tasks.</li>
                    </ul>
                  )}
                </div>

                <div className="glass border border-white/10 rounded-lg p-5">
                  <h4 className="font-semibold text-white mb-3">Recent Contribution Changes</h4>
                  {analysedDiff ? (
                    <div className="space-y-4">
                      {analysedDiff.ai?.contributionSummary && (
                        <div>
                          <p className="text-sm font-medium text-white/50 mb-1">AI Summary</p>
                          <p className="text-sm text-white">{analysedDiff.ai.contributionSummary}</p>
                        </div>
                      )}

                      {analysedDiff.ai?.change_walkthrough && analysedDiff.ai.change_walkthrough.length > 0 && (
                        <div>
                          <p className="text-sm font-medium text-white/50 mb-1">AI Change Walkthrough</p>
                          <ul className="space-y-1 text-sm text-white list-disc list-inside">
                            {analysedDiff.ai.change_walkthrough.map((item, idx) => (
                              <li key={idx}>{item}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div>
                        <p className="text-sm font-medium text-white/50 mb-2">Changed Files</p>
                        {getChangedFiles(analysedDiff.diff).length > 0 ? (
                          <div className="space-y-2">
                            {getChangedFiles(analysedDiff.diff).map((file) => (
                              <div key={file} className="p-3 rounded border border-white/5 glass">
                                <div className="text-sm font-medium text-white">{file}</div>
                                <div className="text-xs text-white/40 mt-1">{explainFileChange(file)}</div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-sm text-white/40">No changed files detected yet. Upload a ZIP in Contributors tab or open Analysed Diff after analysis.</p>
                        )}
                      </div>
                    </div>
                  ) : (
                    <p className="text-sm text-white/40">No analysed diff available yet. Upload a new ZIP and run analysis to populate this section.</p>
                  )}
                </div>
              </div>
            )}

            {/* Analysed Diff Tab */}
            {activeTab === "analysed-diff" && (
              <div className="space-y-4">
                <h3 className="text-xl font-semibold text-white">
                  Analysed Diff
                </h3>
                {analysedDiffLoading && (
                  <div className="flex flex-col items-center gap-3 text-white/40 p-6 glass rounded-lg border border-white/10">
                    <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
                    <div className="text-center">
                      <p className="font-medium">Analyzing contribution with AI...</p>
                      <p className="text-sm text-white/30 mt-1">
                        This may take up to 90 seconds for large projects
                      </p>
                    </div>
                  </div>
                )}
                {analysedDiffError && (
                  <div className="text-sm text-red-300 glass border border-red-500/20 rounded p-3">
                    {analysedDiffError}
                  </div>
                )}
                {!analysedDiffLoading &&
                  !analysedDiffError &&
                  analysedDiff != null && (
                    <div className="space-y-4">
                      {latestFeatureSummary && (
                        <div className="glass border border-white/5 rounded-lg p-4">
                          <h4 className="font-semibold text-white mb-2">Latest Feature Summary</h4>
                          <p className="text-sm text-white/50">{latestFeatureSummary}</p>
                        </div>
                      )}

                      {/* Display note if present (e.g., only one commit) */}
                      {analysedDiff.note && (
                        <div className="glass border border-white/10 rounded-lg p-4">
                          <p className="text-sm text-white/50">{analysedDiff.note}</p>
                        </div>
                      )}

                      <div className="glass border border-white/10 rounded-lg p-4">
                        <h4 className="font-semibold text-white mb-2">Changes Made In Code</h4>
                        {getChangedFiles(analysedDiff.diff).length > 0 ? (
                          <div className="space-y-2">
                            {getChangedFiles(analysedDiff.diff).map((file) => (
                              <div key={file} className="p-3 rounded border border-white/5 glass">
                                <div className="text-sm font-medium text-white">{file}</div>
                                <div className="text-xs text-white/40 mt-1">{explainFileChange(file)}</div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-sm text-white/40">No changed files detected from the generated diff.</p>
                        )}
                      </div>

                      {/* Display AI analysis if available */}
                      {analysedDiff.ai && !analysedDiff.ai.error && (
                        <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-white/10 rounded-lg p-5">
                          <h4 className="font-semibold text-white mb-3 flex items-center gap-2">
                            <svg className="w-5 h-5 text-white/60" fill="currentColor" viewBox="0 0 20 20">
                              <path d="M13 6a3 3 0 11-6 0 3 3 0 016 0zM18 8a2 2 0 11-4 0 2 2 0 014 0zM14 15a4 4 0 00-8 0v3h8v-3zM6 8a2 2 0 11-4 0 2 2 0 014 0zM16 18v-3a5.972 5.972 0 00-.75-2.906A3.005 3.005 0 0119 15v3h-3zM4.75 12.094A5.973 5.973 0 004 15v3H1v-3a3 3 0 013.75-2.906z" />
                            </svg>
                            AI Analysis
                          </h4>
                          {analysedDiff.ai.contributionSummary && (
                            <div className="mb-3">
                              <p className="text-sm font-medium text-white/50 mb-1">Summary:</p>
                              <p className="text-white">{analysedDiff.ai.contributionSummary}</p>
                            </div>
                          )}
                          {analysedDiff.ai.nextSteps && analysedDiff.ai.nextSteps.length > 0 && (
                            <div>
                              <p className="text-sm font-medium text-white/50 mb-2">Suggested Next Steps:</p>
                              <ul className="list-disc list-inside space-y-1 text-white">
                                {analysedDiff.ai.nextSteps.map((step: string, idx: number) => (
                                  <li key={idx}>{step}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {analysedDiff.ai.change_walkthrough && analysedDiff.ai.change_walkthrough.length > 0 && (
                            <div className="mt-3">
                              <p className="text-sm font-medium text-white/50 mb-2">Change Walkthrough:</p>
                              <ul className="list-disc list-inside space-y-1 text-white">
                                {analysedDiff.ai.change_walkthrough.map((item: string, idx: number) => (
                                  <li key={idx}>{item}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}
                      {/* Display AI error if analysis failed */}
                      {analysedDiff.ai?.error && (
                        <div className="glass border border-amber-500/20 rounded-lg p-4">
                          <h4 className="font-semibold text-white mb-2">AI Analysis Unavailable</h4>
                          <p className="text-sm text-white/50">{analysedDiff.ai.error}</p>
                          <p className="text-xs text-white/40 mt-2">
                            Tip: For very large projects, the AI may time out. You can still view the raw diff below.
                          </p>
                        </div>
                      )}
                      {/* Display commit info and diff */}
                      <div className="glass border border-white/10 rounded-lg p-4">
                        <div className="mb-3 text-sm text-white/40">
                          <p><span className="font-medium">Base:</span> {analysedDiff.baseCommit?.substring(0, 7)}</p>
                          <p><span className="font-medium">Head:</span> {analysedDiff.headCommit?.substring(0, 7)}</p>
                        </div>
                        <details className="group">
                          <summary className="cursor-pointer font-medium text-white hover:text-white/60 transition-colors">
                            View Full Diff
                          </summary>
                          <pre className="bg-gray-900 text-gray-100 p-4 rounded overflow-auto whitespace-pre-wrap text-sm mt-3 max-h-[600px]">
                            {analysedDiff.diff || 'No diff available'}
                          </pre>
                        </details>
                      </div>
                    </div>
                  )}
                {!analysedDiffLoading &&
                  !analysedDiffError &&
                  analysedDiff == null && (
                    <div className="text-sm text-white/40">
                      No analysed diff available.
                    </div>
                  )}
              </div>
            )}

            {/* Timeline Tab */}
            {activeTab === "timeline" && (contributionTimeline.length > 0 || project.timeline?.length) ? (
              <div>
                <h3 className="text-xl font-semibold text-white mb-6">
                  Project Timeline
                </h3>
                <div className="space-y-6">
                  {contributionTimeline.length > 0
                    ? contributionTimeline.map((item, index) => (
                      <div key={item.id || index} className="flex items-start gap-4">
                        <div className="flex-shrink-0 w-3 h-3 glass0 rounded-full mt-2"></div>
                        <div className="flex-1">
                          <div className="flex items-center justify-between mb-2">
                            <h4 className="font-medium text-white">
                              {item.aiContributionSummary || "Contribution uploaded and analyzed"}
                            </h4>
                            <span className="text-sm text-white/30">
                              {formatDate(item.createdAt)}
                            </span>
                          </div>
                          <p className="text-sm text-white/40">
                            by {item.contributorUserId || "Contributor"}
                          </p>
                        </div>
                      </div>
                    ))
                    : project.timeline?.map((item, index) => (
                      <div key={index} className="flex items-start gap-4">
                        <div className="flex-shrink-0 w-3 h-3 glass0 rounded-full mt-2"></div>
                        <div className="flex-1">
                          <div className="flex items-center justify-between mb-2">
                            <h4 className="font-medium text-white">
                              {item.milestone}
                            </h4>
                            <span className="text-sm text-white/30">
                              {formatDate(item.date)}
                            </span>
                          </div>
                          <p className="text-sm text-white/40">
                            by {item.contributor}
                          </p>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            ) : activeTab === "timeline" ? (
              <div className="text-white/40">No timeline available.</div>
            ) : null}

            {/* Health History Tab */}
            {activeTab === "health-history" && (
              <div className="space-y-4">
                <h3 className="text-xl font-semibold text-white">Health History</h3>
                {healthTimeline.length === 0 ? (
                  <div className="text-white/40">No health history available yet.</div>
                ) : (
                  <div className="space-y-3">
                    {healthTimeline.map((entry, index) => (
                      <div key={entry.id || index} className="border border-white/10 rounded-lg p-4 glass">
                        <div className="text-sm text-white/30 mb-2">{formatDate(entry.createdAt)}</div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-sm">
                          <div className="flex items-center gap-2">
                            {entry.health?.readme_is_present ? <CheckCircle className="h-4 w-4 text-green-500" /> : <AlertCircle className="h-4 w-4 text-yellow-500" />}
                            <span>README</span>
                          </div>
                          <div className="flex items-center gap-2">
                            {entry.health?.build_successful ? <CheckCircle className="h-4 w-4 text-green-500" /> : <AlertCircle className="h-4 w-4 text-yellow-500" />}
                            <span>Build</span>
                          </div>
                          <div className="flex items-center gap-2">
                            {entry.health?.tests_found_and_passed ? <CheckCircle className="h-4 w-4 text-green-500" /> : <AlertCircle className="h-4 w-4 text-yellow-500" />}
                            <span>Tests</span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Contributors Tab */}
            {activeTab === "contributors" && (
              <div className="space-y-8">
                <div className="flex flex-wrap gap-3">
                  <button
                    onClick={handleSecureDownload}
                    className="flex items-center gap-2 px-4 py-2 glass text-white rounded-lg glass-hover disabled:bg-white/10 transition-colors"
                  >
                    <FileArchive className="h-4 w-4" />
                    Download Code
                  </button>
                </div>

                {/* Drag & Drop ZIP Upload */}
                <div>
                  <h3 className="text-lg font-semibold text-white mb-3">
                    Upload New File (ZIP)
                  </h3>
                  <div
                    onDrop={onDrop}
                    onDragOver={onDragOver}
                    onDragLeave={onDragLeave}
                    className={`border-2 border-dashed rounded-lg p-6 text-center transition-colors ${isDragging
                        ? "border-blue-500 glass"
                        : "border-white/10"
                      }`}
                  >
                    <div className="mb-4 flex flex-col items-center">
                      <Upload className="h-10 w-10 text-white/30 mb-2" />
                      <p className="text-white/50 font-medium">
                        Drag and drop your ZIP here
                      </p>
                      <p className="text-sm text-white/30">or</p>
                      <label className="mt-2 cursor-pointer bg-purple-500/20 text-white px-4 py-2 rounded-lg hover:bg-purple-500/30 transition-colors inline-block">
                        Choose ZIP File
                        <input
                          type="file"
                          accept=".zip"
                          onChange={onFileInputChange}
                          className="hidden"
                        />
                      </label>
                      <p className="text-xs text-white/30 mt-2">
                        Max size 100MB
                      </p>
                    </div>

                    {selectedFile && (
                      <div className="flex items-center justify-between glass p-4 rounded-lg">
                        <div className="flex items-center gap-3">
                          <FileArchive className="h-6 w-6 text-purple-300" />
                          <div className="text-left">
                            <div className="font-medium text-white">
                              {selectedFile.name}
                            </div>
                            <div className="text-sm text-white/30">
                              {(selectedFile.size / (1024 * 1024)).toFixed(2)}{" "}
                              MB
                            </div>
                          </div>
                        </div>
                        <button
                          disabled={isUploading}
                          onClick={async () => {
                            if (selectedFile) {
                              await uploadZipToS3(selectedFile);
                            }
                          }}
                          className="px-4 py-2 bg-purple-500/20 text-white rounded-lg hover:bg-purple-500/30 disabled:bg-white/10 transition-colors"
                        >
                          {isUploading ? "Uploading..." : "Upload"}
                        </button>
                      </div>
                    )}

                    {uploadMessage && (
                      <div className="mt-3 text-sm text-white/50">
                        {uploadMessage}
                      </div>
                    )}
                  </div>
                </div>

                {project.contributors?.length ||
                  project.collaboratorEmails?.length ? (
                  <div>
                    <h3 className="text-xl font-semibold text-white mb-4">
                      Contributors
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {project.contributors?.map((contributor, index) => (
                        <div
                          key={index}
                          className="flex items-center gap-4 p-4 glass rounded-lg"
                        >
                          <div className="w-12 h-12 bg-white/5 rounded-full flex items-center justify-center">
                            <Users className="h-6 w-6 text-white/60" />
                          </div>
                          <div>
                            <div className="font-medium text-white">
                              {contributor.name}
                            </div>
                            <div className="text-sm text-white/40">
                              {contributor.role}
                            </div>
                            {contributor.joinedAt && (
                              <div className="text-xs text-white/30">
                                Joined {formatDate(contributor.joinedAt)}
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                      {!project.contributors?.length &&
                        project.collaboratorEmails?.map((email, idx) => (
                          <div
                            key={idx}
                            className="flex items-center gap-4 p-4 glass rounded-lg"
                          >
                            <div className="w-12 h-12 bg-white/5 rounded-full flex items-center justify-center">
                              <Users className="h-6 w-6 text-white/60" />
                            </div>
                            <div>
                              <div className="font-medium text-white">
                                {email}
                              </div>
                              <div className="text-sm text-white/40">
                                Collaborator
                              </div>
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                ) : (
                  <div className="text-white/40">No contributors yet.</div>
                )}
              </div>
            )}

            {/* Feedback Tab */}
            {activeTab === "feedback" && (
              <div className="space-y-8">
                {/* Feedback Form */}
                <div className="glass rounded-lg p-6">
                  <h3 className="text-lg font-semibold text-white mb-4">
                    Leave Feedback
                  </h3>
                  <form onSubmit={handleFeedbackSubmit}>
                    <textarea
                      value={feedbackText}
                      onChange={(e) => setFeedbackText(e.target.value)}
                      placeholder="Share your thoughts, suggestions, or questions about this project..."
                      className="w-full h-32 px-4 py-3 border border-white/10 rounded-lg focus:outline-none focus:border-white/20 resize-none"
                    />
                    <div className="flex justify-end mt-4">
                      <button
                        type="submit"
                        disabled={!feedbackText.trim()}
                        className="flex items-center gap-2 px-6 py-2 bg-white/10 text-white rounded-lg hover:bg-white/15 disabled:bg-white/10 disabled:cursor-not-allowed transition-colors"
                      >
                        <Send className="h-4 w-4" />
                        Submit Feedback
                      </button>
                    </div>
                  </form>
                </div>

                {/* Existing + Local Feedback (dynamic) */}
                <div>
                  <h3 className="text-lg font-semibold text-white mb-6">
                    Community Feedback
                  </h3>
                  <div className="space-y-6">
                    {(() => {
                      const combined = [
                        ...localFeedback,
                        ...(project.feedback ?? []),
                      ];
                      return combined.length ? (
                        combined.map((feedback, index) => (
                          <div
                            key={index}
                            className="glass border border-white/10 rounded-lg p-6"
                          >
                            <div className="flex items-center justify-between mb-4">
                              <div className="flex items-center gap-3">
                                <div className="w-8 h-8 bg-white/5 rounded-full flex items-center justify-center">
                                  <Users className="h-4 w-4 text-white/60" />
                                </div>
                                <span className="font-medium text-white">
                                  {feedback.user}
                                </span>
                              </div>
                              <span className="text-sm text-white/30">
                                {formatDate(feedback.createdAt)}
                              </span>
                            </div>
                            <p className="text-white/50">{feedback.text}</p>
                          </div>
                        ))
                      ) : (
                        <div className="text-white/40">No feedback yet.</div>
                      );
                    })()}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Adopt Project Modal */}
        {showAdoptModal && (
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
            <div className="glass rounded-lg p-8 max-w-md w-full">
              <h2 className="text-2xl font-bold text-white mb-4">
                Adopt This Project
              </h2>
              <p className="text-white/40 mb-6">
                By adopting this project, you're committing to contribute to its
                development. Your name will be added to the contributors list
                and timeline.
              </p>
              <input
                type="text"
                value={contributorName}
                onChange={(e) => setContributorName(e.target.value)}
                placeholder="Enter your name"
                className="w-full px-4 py-3 border border-white/10 rounded-lg focus:outline-none focus:border-white/20 mb-6"
              />
              <div className="flex gap-4">
                <button
                  onClick={() => setShowAdoptModal(false)}
                  className="flex-1 px-4 py-2 border border-white/10 rounded-lg hover:glass transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAdoptProject}
                  disabled={!contributorName.trim()}
                  className="flex-1 px-4 py-2 bg-purple-500/20 text-white rounded-lg hover:bg-purple-500/30 disabled:bg-white/10 disabled:cursor-not-allowed transition-colors"
                >
                  Adopt Project
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ProjectDetail;
