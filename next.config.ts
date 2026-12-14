import type { NextConfig } from "next";

const config: NextConfig = {
  // Don't let `next dev` create or update AGENTS.md in the project root.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    agentFeedback: false,
  },
};
export default config;
