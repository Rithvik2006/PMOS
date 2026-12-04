import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Downloads read these templates from disk at runtime.
  outputFileTracingIncludes: {
    "/department-reports/ppt": ["./lib/report-ppt/template.pptx"],
    "/mes-extractor/report": ["./lib/report-ppt/template.pptx", "./lib/mes/official-template.pptx"],
    "/gb-meetings/**/ppt": ["./lib/report-ppt/template.pptx"],
    "/mb-pipeline/export": ["./lib/mb-pipeline/template.xlsx"],
  },
};

export default nextConfig;
