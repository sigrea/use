// @vitest-environment node

import { createScope, disposeScope, runWithScope } from "@sigrea/core";
import { describe, expect, it, vi } from "vite-plus/test";

import { createEventHook } from "./index";

describe("createEventHook", () => {
	it("triggers listeners in registration order and resolves their return values", async () => {
		const hook = createEventHook<number>();
		const calls: number[] = [];

		hook.on((value) => {
			calls.push(value);
			return value * 2;
		});
		hook.on((value) => {
			calls.push(value + 1);
			return value * 3;
		});

		await expect(hook.trigger(2)).resolves.toEqual([4, 6]);
		expect(calls).toEqual([2, 3]);
	});

	it("supports async listeners", async () => {
		const hook = createEventHook<string>();

		hook.on(async (value) => {
			return value.toUpperCase();
		});

		await expect(hook.trigger("ready")).resolves.toEqual(["READY"]);
	});

	it("rejects when an async listener rejects", async () => {
		const hook = createEventHook<string>();

		hook.on(async () => {
			throw new Error("failed");
		});

		await expect(hook.trigger("ready")).rejects.toThrow("failed");
	});

	it("throws when a listener throws before returning", () => {
		const hook = createEventHook<string>();

		hook.on(() => {
			throw new Error("failed");
		});

		expect(() => hook.trigger("ready")).toThrow("failed");
	});

	it("reports earlier rejections when a listener throws synchronously", async () => {
		const hook = createEventHook<void>();
		const asyncError = new Error("earlier");
		const syncError = new Error("later");
		const report = vi.fn();
		const skipped = vi.fn();
		vi.stubGlobal("reportError", report);
		try {
			hook.on(() => Promise.reject(asyncError));
			hook.on(() => {
				throw syncError;
			});
			hook.on(skipped);

			expect(() => hook.trigger()).toThrow(syncError);
			expect(skipped).not.toHaveBeenCalled();
			await vi.waitFor(() =>
				expect(report).toHaveBeenCalledExactlyOnceWith(asyncError),
			);
		} finally {
			vi.unstubAllGlobals();
		}
	});

	it("registers the same listener once", async () => {
		const hook = createEventHook<number>();
		const calls: number[] = [];
		const listener = (value: number) => {
			calls.push(value);
		};

		hook.on(listener);
		hook.on(listener);
		await hook.trigger(1);

		expect(calls).toEqual([1]);
	});

	it("removes a listener from the returned off handle", async () => {
		const hook = createEventHook<number>();
		const calls: number[] = [];
		const listener = (value: number) => {
			calls.push(value);
		};
		const { off } = hook.on(listener);

		await hook.trigger(1);
		off();
		await hook.trigger(2);

		expect(calls).toEqual([1]);
	});

	it("removes a listener from off", async () => {
		const hook = createEventHook<number>();
		const calls: number[] = [];
		const listener = (value: number) => {
			calls.push(value);
		};

		hook.on(listener);
		hook.off(listener);
		await hook.trigger(1);

		expect(calls).toEqual([]);
	});

	it("clears all listeners", async () => {
		const hook = createEventHook<number>();
		const calls: number[] = [];

		hook.on((value) => calls.push(value));
		hook.on((value) => calls.push(value + 1));
		hook.clear();

		await hook.trigger(1);
		hook.on((value) => calls.push(value + 2));
		await hook.trigger(2);

		expect(calls).toEqual([4]);
	});

	it("uses the listener set snapshot for each trigger", async () => {
		const hook = createEventHook<number>();
		const calls: number[] = [];
		const second = (value: number) => {
			calls.push(value + 1);
		};
		const first = (value: number) => {
			calls.push(value);
			hook.off(second);
		};

		hook.on(first);
		hook.on(second);

		await hook.trigger(1);
		await hook.trigger(2);

		expect(calls).toEqual([1, 2, 2]);
	});

	it("removes scoped listeners when the scope is disposed", async () => {
		const hook = createEventHook<number>();
		const calls: number[] = [];
		const scope = createScope();

		runWithScope(scope, () => {
			hook.on((value) => calls.push(value));
		});

		await hook.trigger(1);
		disposeScope(scope);
		await hook.trigger(2);

		expect(calls).toEqual([1]);
	});

	it("keeps a listener registered by another scope", async () => {
		const hook = createEventHook<number>();
		const firstScope = createScope();
		const secondScope = createScope();
		const listener = (value: number) => value;
		runWithScope(firstScope, () => hook.on(listener));
		const second = runWithScope(secondScope, () => hook.on(listener));

		await expect(hook.trigger(1)).resolves.toEqual([1]);
		disposeScope(firstScope);
		await expect(hook.trigger(2)).resolves.toEqual([2]);
		second.off();
		second.off();
		await expect(hook.trigger(3)).resolves.toEqual([]);
		disposeScope(secondScope);
	});

	it.each(["off", "clear"] as const)(
		"keeps obsolete handles from removing a registration after %s",
		async (remove) => {
			const hook = createEventHook<number>();
			const scope = createScope();
			const listener = (value: number) => value;
			const old = runWithScope(scope, () => hook.on(listener));
			hook.on(listener);
			hook[remove](listener);
			await expect(hook.trigger(1)).resolves.toEqual([]);
			const current = hook.on(listener);
			old.off();
			disposeScope(scope);
			await expect(hook.trigger(2)).resolves.toEqual([2]);
			current.off();
			await expect(hook.trigger(3)).resolves.toEqual([]);
		},
	);

	it("can be imported and created without browser globals", async () => {
		const mod = await import("./index");
		const hook = mod.createEventHook<string>();
		const calls: string[] = [];

		hook.on((value) => calls.push(value));
		await hook.trigger("ready");

		expect(globalThis.window).toBeUndefined();
		expect(calls).toEqual(["ready"]);
	});
});
