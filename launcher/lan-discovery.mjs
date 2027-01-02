import dgram from "node:dgram";

export const LAN_DISCOVERY_PORT = 43_291;
const REQUEST = "MOODLE_CLIENT_DISCOVER_V1";
const PROTOCOL = "moodle-client-discovery-v1";

const isUsableMoodleUrl = (value) => {
  try {
    const url = new URL(value);
    const hostname = url.hostname.replace(/^\[|\]$/g, "").toLowerCase();
    return (
      ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password &&
      hostname !== "localhost" &&
      hostname !== "::1" &&
      !hostname.startsWith("127.") &&
      !hostname.endsWith(".localhost")
    );
  } catch {
    return false;
  }
};

export const discoverMoodle = ({ host = "255.255.255.255", port = LAN_DISCOVERY_PORT, timeoutMs = 2500 } = {}) =>
  new Promise((resolve, reject) => {
    const socket = dgram.createSocket("udp4");
    const found = new Set();
    let bound = false;
    let finished = false;
    let timer;

    const finish = (error) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      if (bound) socket.close();
      if (error) reject(error);
      else resolve([...found].sort());
    };

    socket.on("error", finish);
    socket.on("message", (message) => {
      let response;
      try {
        response = JSON.parse(message.toString("utf8"));
      } catch {
        return;
      }
      if (response?.protocol === PROTOCOL && isUsableMoodleUrl(response.url)) {
        found.add(response.url);
      }
    });
    socket.bind(0, () => {
      bound = true;
      socket.setBroadcast(host === "255.255.255.255");
      socket.send(REQUEST, port, host, (error) => {
        if (error) finish(error);
      });
      timer = setTimeout(() => finish(), timeoutMs);
    });
  });
