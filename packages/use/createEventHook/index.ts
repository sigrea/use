import { getCurrentScope, onDispose } from "@sigrea/core";

import type {
	EventHookArgs,
	EventHookCallback,
	EventHookOff,
	EventHookOn,
	EventHookReturn,
} from "../types";

function reportHookError(error: unknown): void {
	if (typeof globalThis.reportError === "function") {
		globalThis.reportError(error);
	} else {
		console.error(error);
	}
}

function reportRejections(results: unknown[]): void {
	for (const result of results) {
		Promise.resolve(result).catch(reportHookError);
	}
}

function createListeners<T>() {
	const registrations = new Map<EventHookCallback<T>, Set<() => void>>();

	const off: EventHookOff<T> = (fn) => {
		for (const dispose of registrations.get(fn) ?? []) {
			dispose();
		}
	};

	const clear = () => {
		for (const fn of registrations.keys()) {
			off(fn);
		}
	};

	const on: EventHookOn<T> = (fn) => {
		const owners = registrations.get(fn) ?? new Set<() => void>();
		let detach: (() => void) | undefined;
		const offFn = () => {
			if (!owners.delete(offFn)) {
				return;
			}
			detach?.();
			detach = undefined;
			if (owners.size === 0) {
				registrations.delete(fn);
			}
		};
		owners.add(offFn);
		registrations.set(fn, owners);
		const scope = getCurrentScope();
		if (scope !== undefined) {
			detach = onDispose(offFn, scope);
		}

		return {
			off: offFn,
		};
	};

	const invoke = (...args: EventHookArgs<T>) => {
		const results: unknown[] = [];
		try {
			for (const fn of Array.from(registrations.keys())) {
				results.push(fn(...args));
			}
		} catch (error) {
			// A synchronous throw leaves no returned promise to observe earlier listeners.
			reportRejections(results);
			throw error;
		}
		return results;
	};

	return { on, off, clear, invoke };
}

export function createEventHook<T = unknown>(): EventHookReturn<T> {
	const { on, off, clear, invoke } = createListeners<T>();
	return {
		on,
		off,
		trigger: (...args) => Promise.all(invoke(...args)),
		clear,
	};
}

export function createEventNotifier<T>() {
	const { on, invoke } = createListeners<T>();
	return {
		on,
		notify: (...args: EventHookArgs<T>) => reportRejections(invoke(...args)),
	};
}
