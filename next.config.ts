import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Allow React/HMR resources when the development server is opened from a phone on the local network.
  allowedDevOrigins: [
    '127.0.0.1',
    'localhost',
    '192.168.178.52',
    '172.20.10.3',
    '192.168.2.74',
    '192.168.2.70',
    '192.168.2.62',
    '192.168.13.192',
    '100.87.224.97',
  ],
};

export default nextConfig;
