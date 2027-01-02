import assert from "node:assert/strict";
import dgram from "node:dgram";
import { once } from "node:events";
import test from "node:test";
import { discoverMoodle, LAN_DISCOVERY_PORT } from "./lan-discovery.mjs";

const startResponder = async (url) => {
  const socket = dgram.createSocket("udp4");
  socket.on("message", (message, remote) => {
    if (message.toString("utf8") !== "MOODLE_CLIENT_DISCOVER_V1") return;
    socket.send(
      JSON.stringify({ protocol: "moodle-client-discovery-v1", url }),
      remote.port,
      remote.address,
    );
  });
  socket.bind(0, "127.0.0.1");
  await once(socket, "listening");
  return { socket, port: socket.address().port };
};

test("discovers an advertised Moodle URL without the Internet", async (t) => {
  const responder = await startResponder("http://192.168.1.10/moodle");
  t.after(() => responder.socket.close());

  const found = await discoverMoodle({
    host: "127.0.0.1",
    port: responder.port || LAN_DISCOVERY_PORT,
    timeoutMs: 100,
  });

  assert.deepEqual(found, ["http://192.168.1.10/moodle"]);
});

test("ignores localhost announcements that cannot be reached by other PCs", async (t) => {
  const responder = await startResponder("http://localhost/moodle");
  t.after(() => responder.socket.close());

  const found = await discoverMoodle({
    host: "127.0.0.1",
    port: responder.port || LAN_DISCOVERY_PORT,
    timeoutMs: 100,
  });

  assert.deepEqual(found, []);
});
