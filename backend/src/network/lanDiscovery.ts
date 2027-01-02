import dgram from "node:dgram";
import type { Socket } from "node:dgram";
import type { AddressInfo } from "node:net";

export const LAN_DISCOVERY_PORT = 43_291;
export const LAN_DISCOVERY_REQUEST = "MOODLE_CLIENT_DISCOVER_V1";
export const LAN_DISCOVERY_PROTOCOL = "moodle-client-discovery-v1";

const isLoopback = (hostname: string): boolean => {
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  return host === "localhost" || host === "::1" || host.startsWith("127.") || host.endsWith(".localhost");
};

export const startLanDiscovery = (moodleUrl: string, port = LAN_DISCOVERY_PORT): Socket => {
  const parsedUrl = new URL(moodleUrl);
  if (!["http:", "https:"].includes(parsedUrl.protocol) || isLoopback(parsedUrl.hostname)) {
    throw new Error("LAN discovery requires an HTTP(S) Moodle URL reachable from other computers.");
  }

  const socket = dgram.createSocket("udp4");
  socket.on("error", (error) => {
    console.error(`LAN discovery stopped: ${error.message}`);
    socket.close();
  });
  socket.on("message", (message, remote) => {
    if (message.toString("utf8") !== LAN_DISCOVERY_REQUEST) return;

    const response = JSON.stringify({ protocol: LAN_DISCOVERY_PROTOCOL, url: moodleUrl });
    socket.send(response, remote.port, remote.address, (error) => {
      if (error) console.error(`LAN discovery response failed: ${error.message}`);
    });
  });
  socket.bind(port, "0.0.0.0", () => {
    const listeningPort = (socket.address() as AddressInfo).port;
    console.log(`   LAN discovery: UDP ${listeningPort}`);
  });
  return socket;
};
