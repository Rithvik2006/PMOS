import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The PowerPoint downloads read the Roohafza template from disk at runtime.
  outputFileTracingIncludes: {
    "/department-reports/ppt": ["./lib/report-ppt/template.pptx"],
    "/mes-extractor/report": ["./lib/report-ppt/template.pptx", "./lib/mes/official-template.pptx"],
    "/gb-meetings/**/ppt": ["./lib/report-ppt/template.pptx"],
  },
};

export default nextConfig;
