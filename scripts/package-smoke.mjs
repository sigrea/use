import assert from "node:assert/strict";
import { createRequire } from "node:module";
import * as use from "@sigrea/use";

const require = createRequire(import.meta.url);
assert.equal(require("@sigrea/use"), use);
const { createScope, disposeScope, runWithScope } = require("@sigrea/core");

const events = use.createEvents();
const scope = createScope();
const received = [];
runWithScope(scope, () => events.on("change", (value) => received.push(value)));

await events.send("change", 1);
disposeScope(scope);
await events.send("change", 2);

assert.deepEqual(received, [1]);
