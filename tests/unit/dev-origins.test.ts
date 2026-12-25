import { describe, expect, it } from "vitest";
import nextConfig, { resolveAllowedDevOrigins } from "../../next.config";

describe("resolveAllowedDevOrigins", () => {
  it("always includes IPv4 loopback and appends unique non-internal IPv4 interface addresses", () => {
    const origins = resolveAllowedDevOrigins({
      "Wi-Fi": [
        {
          address: "192.168.1.3",
          netmask: "255.255.255.0",
          family: "IPv4",
          mac: "00:11:22:33:44:55",
          internal: false,
          cidr: "192.168.1.3/24",
        },
        {
          address: "fe80::1",
          netmask: "ffff:ffff:ffff:ffff::",
          family: "IPv6",
          mac: "00:11:22:33:44:55",
          internal: false,
          cidr: "fe80::1/64",
          scopeid: 1,
        },
      ],
      Loopback: [
        {
          address: "127.0.0.1",
          netmask: "255.0.0.0",
          family: "IPv4",
          mac: "00:00:00:00:00:00",
          internal: true,
          cidr: "127.0.0.1/8",
        },
      ],
      Ethernet: [
        {
          address: "192.168.1.3",
          netmask: "255.255.255.0",
          family: "IPv4",
          mac: "00:11:22:33:44:56",
          internal: false,
          cidr: "192.168.1.3/24",
        },
        {
          address: "10.0.0.12",
          netmask: "255.255.255.0",
          family: "IPv4",
          mac: "00:11:22:33:44:57",
          internal: false,
          cidr: "10.0.0.12/24",
        },
      ],
    });

    expect(origins).toEqual(["127.0.0.1", "192.168.1.3", "10.0.0.12"]);
  });

  it("configures Next.js allowedDevOrigins with the resolved host origins", () => {
    expect(nextConfig.allowedDevOrigins).toContain("127.0.0.1");
    expect(nextConfig.allowedDevOrigins).toEqual(resolveAllowedDevOrigins());
  });
});
