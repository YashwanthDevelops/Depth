import os from "node:os";
import type { NextConfig } from "next";

export function resolveAllowedDevOrigins(
  interfaces: NodeJS.Dict<os.NetworkInterfaceInfo[]> = os.networkInterfaces(),
): string[] {
  const origins = new Set<string>(["127.0.0.1"]);

  for (const entries of Object.values(interfaces)) {
    for (const entry of entries ?? []) {
      if (!entry.internal && entry.family === "IPv4" && entry.address) {
        origins.add(entry.address);
      }
    }
  }

  return Array.from(origins);
}

const nextConfig: NextConfig = {
  reactStrictMode: true,
  allowedDevOrigins: resolveAllowedDevOrigins(),
};

export default nextConfig;
