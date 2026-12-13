import assert from "node:assert/strict";

export const peers = ["@sigrea/core@0.7.0"];

export async function smoke(load) {
	const { createEvents } = await load("@sigrea/use");
	const events = createEvents();
	const received = [];
	const stop = events.on("change", (value) => received.push(value));

	await events.send("change", 1);
	stop();
	await events.send("change", 2);

	assert.deepEqual(received, [1]);
}
