import { useState, useEffect, useCallback, useRef } from "react";
import { Search, Code } from "lucide-react";
import ProjectCard from "../components/ProjectCard";

interface Project {
  id: string;
  title: string;
  description: string;
  category: string;
  languages: string; // JSON string
  originalRepoUrl: string;
  s3ObjectUrl: string;
  reasonHalted: string;
  aiSummary?: string;
  links: {
    documentation?: string;
    demo?: string;
  };
  collaboratorEmails: string[];
  createdAt: string;
  updatedAt: string;
}

// Backend response item (loose but typed to avoid 'any')
type BackendProject = {
  id?: string;
  _id?: string;
  title?: string;
  name?: string;
  metadata?: {
    title?: string;
    description?: string;
    category?: string;
    reasonHalted?: string;
  };
  description?: string;
  category?: string;
  languages?: string | string[];
  originalRepoUrl?: string;
  repoUrl?: string;
  s3ObjectUrl?: string;
  s3Url?: string;
  projectFile?: { s3Url?: string };
  reasonHalted?: string;
  reason?: string;
  aiSummary?: string;
  summary?: string;
  report?: { summary?: string };
  links?: { documentation?: string; demo?: string };
  documentation?: string;
  demo?: string;
  collaboratorEmails?: string[];
  createdAt?: string;
  updatedAt?: string;
  modifiedAt?: string;
};

const BrowseProjects = () => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [filteredProjects, setFilteredProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [reasonFilter, setReasonFilter] = useState("");
  const [serverSearching, setServerSearching] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  const categories = [
    "Web Development",
    "Mobile App",
    "Machine Learning",
    "IoT",
    "Game Development",
    "Blockchain",
    "DevOps",
    "Data Science",
    "Other",
  ];

  const reasons = [
    "Time Constraints",
    "Lack of Skills",
    "Lost Interest",
    "Technical Challenges",
    "Funding Issues",
    "Market Changes",
    "Other",
  ];

  useEffect(() => {
    const fetchProjects = async () => {
      try {
        const response = await fetch("/api/projects", {
          method: "GET",
          headers: {
                Accept: "application/json",
          }
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data: unknown = await response.json();

        // Accept either an array or an object with a 'projects' array
        const rawList: BackendProject[] = Array.isArray(data)
          ? (data as BackendProject[])
          : Array.isArray((data as { projects?: unknown })?.projects)
          ? (data as { projects?: BackendProject[] }).projects ?? []
          : [];

        // Normalize to the UI's Project shape
        const normalized: Project[] = rawList.map((p: BackendProject) => {
          const id = p.id || p._id || "";
          const languagesStr = Array.isArray(p.languages)
            ? JSON.stringify(p.languages)
            : typeof p.languages === "string"
            ? p.languages
            : JSON.stringify([]);
          return {
            id,
            title: p.title || p.name || p.metadata?.title || "Untitled Project",
            description: p.description || p.metadata?.description || "",
            category: p.category || p.metadata?.category || "Other",
            languages: languagesStr,
            originalRepoUrl: p.originalRepoUrl || p.repoUrl || "",
            s3ObjectUrl: p.s3ObjectUrl || p.s3Url || p.projectFile?.s3Url || "",
            reasonHalted:
              p.reasonHalted || p.reason || p.metadata?.reasonHalted || "Other",
            aiSummary: p.aiSummary || p.summary || p.report?.summary,
            links:
              p.links ||
              ({
                documentation: p.documentation,
                demo: p.demo,
              } as Project["links"]),
            collaboratorEmails: Array.isArray(p.collaboratorEmails)
              ? p.collaboratorEmails
              : [],
            createdAt: p.createdAt || new Date().toISOString(),
            updatedAt: p.updatedAt || p.modifiedAt || "",
          };
        });
        setProjects(normalized);
      } catch (error) {
        console.error("Error fetching projects:", error);
        setProjects([]);
      } finally {
        setLoading(false);
      }
    };
    fetchProjects();
  }, []);

  const filterProjects = useCallback(() => {
    let filtered = Array.isArray(projects) ? [...projects] : [];

    // Client filtering only applies when server search empty
    if (searchTerm && !serverSearching) {
      const term = searchTerm.toLowerCase();
      filtered = filtered.filter((project) => {
        const inTitle = project.title.toLowerCase().includes(term);
        const inDesc = project.description.toLowerCase().includes(term);
        let inLang = false;
        try {
          const langs = JSON.parse(project.languages);
          if (Array.isArray(langs)) {
            inLang = langs.some((l) => String(l).toLowerCase().includes(term));
          }
        } catch {
          inLang = String(project.languages || '').toLowerCase().includes(term);
        }
        return inTitle || inDesc || inLang;
      });
    }

    if (categoryFilter) {
      filtered = filtered.filter((p) => p.category === categoryFilter);
    }
    if (reasonFilter) {
      filtered = filtered.filter((p) => p.reasonHalted === reasonFilter);
    }

    setFilteredProjects(filtered);
  }, [projects, searchTerm, categoryFilter, reasonFilter]);

  useEffect(() => {
    filterProjects();
  }, [filterProjects]);

  // Debounced server-side search
  useEffect(() => {
    const term = searchTerm.trim();
    if (!term) {
      setServerSearching(false);
      return;
    }
    setServerSearching(true);
    if (abortRef.current) abortRef.current.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/projects/search?q=${encodeURIComponent(term)}`, {
          headers: { Accept: 'application/json' },
          signal: controller.signal
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.projects)) {
            // Map server search result shape to Project shape best-effort
            const mapped: Project[] = data.projects.map((p: any) => ({
              id: p.id,
              title: p.title || 'Untitled Project',
              description: p.description || '',
              category: 'Other',
              languages: JSON.stringify([]),
              originalRepoUrl: '',
              s3ObjectUrl: '',
              reasonHalted: 'Other',
              aiSummary: p.aiSummary,
              links: { },
              collaboratorEmails: [],
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString()
            }));
            setFilteredProjects(mapped);
          }
        }
      } catch (e) {
        // ignore (user typing quickly / aborted)
      } finally {
        setServerSearching(false);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [searchTerm]);

  const clearFilters = () => {
    setSearchTerm("");
    setCategoryFilter("");
    setReasonFilter("");
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white/30"></div>
      </div>
    );
  }

  const list = Array.isArray(filteredProjects) ? filteredProjects : [];

  return (
    <div className="min-h-screen bg-background pt-24 pb-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-display text-white">Browse Projects</h1>
        </div>

        {/* Search and Filters */}
        <div className="glass rounded-2xl p-5 mb-6">
          <div className="relative mb-4">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-white/30 h-4 w-4" />
            <input
              type="text"
              placeholder="Search by title, description, language"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-11 pr-4 py-3 bg-white/5 border border-white/10 rounded-pill text-white placeholder-white/30 text-sm focus:outline-none focus:border-white/20 transition-all"
            />
          </div>

          <div className="flex gap-3 items-end flex-wrap">
            <div>
              <label className="block text-[10px] uppercase tracking-wider font-medium text-white/40 mb-1.5">
                Category
              </label>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="w-56 bg-white/5 border border-white/10 rounded-pill px-4 py-2.5 text-white text-sm focus:outline-none focus:border-white/20 transition-all"
              >
                <option value="" className="bg-[#030014] text-white">All</option>
                {categories.map((c) => (
                  <option key={c} value={c} className="bg-[#030014] text-white">
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[10px] uppercase tracking-wider font-medium text-white/40 mb-1.5">
                Reason Halted
              </label>
              <select
                value={reasonFilter}
                onChange={(e) => setReasonFilter(e.target.value)}
                className="w-56 bg-white/5 border border-white/10 rounded-pill px-4 py-2.5 text-white text-sm focus:outline-none focus:border-white/20 transition-all"
              >
                <option value="" className="bg-[#030014] text-white">All</option>
                {reasons.map((r) => (
                  <option key={r} value={r} className="bg-[#030014] text-white">
                    {r}
                  </option>
                ))}
              </select>
            </div>
            <button
              onClick={clearFilters}
              className="px-4 py-2.5 text-white/40 border border-white/10 rounded-pill hover:text-white hover:border-white/20 text-sm transition-all"
            >
              Clear
            </button>
          </div>
        </div>

        {/* Results */}
        <div className="mb-4 text-white/40 flex items-center gap-3 text-sm">
          <span>Found {list.length} project{list.length !== 1 ? 's' : ''}</span>
          {serverSearching && <span className="text-[10px] text-purple-400 animate-pulse uppercase tracking-wider">Searching...</span>}
        </div>

        {/* Projects Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {list.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </div>

        {list.length === 0 && (
          <div className="text-center py-16">
            <Code className="h-10 w-10 text-white/20 mx-auto mb-4" />
            <h3 className="text-lg font-heading text-white/60 mb-2">
              No projects found
            </h3>
            <p className="text-white/30 text-sm mb-6">
              Try adjusting your search criteria or browse all projects.
            </p>
            <button
              onClick={clearFilters}
              className="px-6 py-2.5 glass glass-hover rounded-pill text-white/60 hover:text-white text-sm font-medium transition-all"
            >
              Clear All Filters
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default BrowseProjects;
