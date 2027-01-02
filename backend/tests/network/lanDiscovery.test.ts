import dgram from "node:dgram";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { describe, expect, it } from "vitest";
import {
  LAN_DISCOVERY_PROTOCOL,
  LAN_DISCOVERY_REQUEST,
  startLanDiscovery,
} from "../../src/network/lanDiscovery.js";

describe("Découverte Moodle sur le réseau local", () => {
  it("refuse d'annoncer une adresse localhost", () => {
    expect(() => startLanDiscovery("http://localhost/moodle")).toThrow(/reachable from other computers/);
  });

  it("répond uniquement à la requête de découverte attendue", async () => {
    const server = startLanDiscovery("http://192.168.1.10/moodle", 0);
    const client = dgram.createSocket("udp4");
    try {
      await once(server, "listening");
      await new Promise<void>((resolve) => client.bind(0, "127.0.0.1", resolve));
      const { port } = server.address() as AddressInfo;
      const response = once(client, "message");
      client.send(LAN_DISCOVERY_REQUEST, port, "127.0.0.1");

      const [message] = await response;
      expect(JSON.parse(message.toString("utf8"))).toEqual({
        protocol: LAN_DISCOVERY_PROTOCOL,
        url: "http://192.168.1.10/moodle",
      });
    } finally {
      client.close();
      server.close();
    }
  });
});
