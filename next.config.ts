import type { NextConfig } from "next";

const configuredDevOrigins = (process.env.NEXT_ALLOWED_DEV_ORIGINS ?? process.env.LOCAL_DEV_HOST ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

const nextConfig: NextConfig = {
  // Allow React/HMR resources when the development server is opened from a phone on the local network.
  allowedDevOrigins: configuredDevOrigins,
};

export default nextConfig;
