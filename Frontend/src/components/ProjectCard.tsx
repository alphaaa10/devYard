import React from "react";
import { Link } from "react-router-dom";
import {
  Calendar,
  Users,
  ExternalLink,
  Clock,
  FileArchive,
} from "lucide-react";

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
  links?: {
    documentation?: string;
    demo?: string;
  };
  collaboratorEmails: string[];
  createdAt: string;
  updatedAt: string;
}

interface ProjectCardProps {
  project: Project;
}

const ProjectCard: React.FC<ProjectCardProps> = ({ project }) => {
  const getCategoryColor = (category: string) => {
    const colors = {
      "Web Development": "bg-blue-500/20 text-blue-300",
      "Mobile App": "bg-purple-500/20 text-purple-300",
      "Machine Learning": "bg-emerald-500/20 text-emerald-300",
      IoT: "bg-orange-500/20 text-orange-300",
      "Game Development": "bg-pink-500/20 text-pink-300",
      Blockchain: "bg-indigo-500/20 text-indigo-300",
      DevOps: "bg-red-500/20 text-red-300",
      "Data Science": "bg-teal-500/20 text-teal-300",
      Other: "bg-white/10 text-white/60",
    };
    return colors[category as keyof typeof colors] || colors.Other;
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  return (
    <div className="glass glass-hover rounded-2xl overflow-hidden group transition-all duration-300 hover:scale-[1.02]">
      {/* Header */}
      <div className="p-6 pb-4">
        <div className="flex items-start justify-between mb-3">
          <span
            className={`px-3 py-1 rounded-pill text-[10px] uppercase tracking-wider font-medium ${getCategoryColor(
              project.category
            )}`}
          >
            {project.category}
          </span>
          <span className="px-2.5 py-1 rounded-pill text-[10px] uppercase tracking-wider font-medium bg-emerald-500/20 text-emerald-300">
            Active
          </span>
        </div>

        <h3 className="text-lg font-heading text-white mb-2 group-hover:text-white/90 transition-colors">
          {project.title}
        </h3>

        <p className="text-white/40 text-sm line-clamp-3 mb-4 leading-relaxed">
          {project.description}
        </p>

        {/* Languages */}
        <div className="flex flex-wrap gap-1.5 mb-4">
          {(() => {
            try {
              const langs = JSON.parse(project.languages);
              return Array.isArray(langs) ? (
                langs.slice(0, 3).map((language: string, index: number) => (
                  <span
                    key={index}
                    className="bg-white/5 text-white/50 px-2.5 py-1 rounded-pill text-[10px] uppercase tracking-wider font-medium"
                  >
                    {language}
                  </span>
                ))
              ) : (
                <span className="bg-white/5 text-white/50 px-2.5 py-1 rounded-pill text-[10px] uppercase tracking-wider font-medium">
                  {project.languages}
                </span>
              );
            } catch {
              return (
                <span className="bg-white/5 text-white/50 px-2.5 py-1 rounded-pill text-[10px] uppercase tracking-wider font-medium">
                  {project.languages}
                </span>
              );
            }
          })()}
        </div>
      </div>

      {/* Metadata */}
      <div className="px-6 pb-4 space-y-2">
        <div className="flex items-center text-xs text-white/30">
          <Clock className="h-3.5 w-3.5 mr-2" />
          <span>Halted: {project.reasonHalted}</span>
        </div>

        <div className="flex items-center justify-between text-xs text-white/30">
          <div className="flex items-center">
            <Users className="h-3.5 w-3.5 mr-1" />
          </div>
          <div className="flex items-center">
            <Calendar className="h-3.5 w-3.5 mr-1" />
            <span>{formatDate(project.createdAt)}</span>
          </div>
        </div>
      </div>

      {/* Links */}
      {(project.s3ObjectUrl ||
        project.links?.demo ||
        project.links?.documentation) && (
        <div className="px-6 pb-4 pt-4 border-t border-white/5">
          <div className="flex justify-between items-center">
            {project.s3ObjectUrl && (
              <a
                href={project.s3ObjectUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 text-white/40 hover:text-white text-xs font-medium transition-colors"
              >
                <FileArchive size={14} />
                Download
              </a>
            )}

            <div className="flex items-center gap-3">
              {project.links?.demo && (
                <a
                  href={project.links.demo}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-white/30 hover:text-white text-xs transition-colors"
                >
                  <ExternalLink size={12} />
                  Demo
                </a>
              )}
              {project.links?.documentation && (
                <a
                  href={project.links.documentation}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-white/30 hover:text-white text-xs transition-colors"
                >
                  <ExternalLink size={12} />
                  Docs
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {/* View Details Link */}
      <div className="px-6 pb-6">
        <Link
          to={`/project/${project.id}`}
          data-cursor="View"
          className="inline-block w-full text-center glass glass-hover py-2.5 px-4 rounded-pill text-white/60 hover:text-white text-sm font-medium transition-all"
        >
          View Details
        </Link>
      </div>
    </div>
  );
};

export default ProjectCard;
