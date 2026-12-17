import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_CAREGIVER_PREVIEW: String(
      process.env.VERCEL_ENV === "preview" &&
      process.env.VERCEL_GIT_COMMIT_REF === "experiment/psych-caregiver-podcast"
    ),
  },
};

export default nextConfig;
