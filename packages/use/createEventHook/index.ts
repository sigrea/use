import { getCurrentScope, onDispose } from "@sigrea/core";

import type {
	EventHookCallback,
	EventHookOff,
	EventHookOn,
	EventHookReturn,
	EventHookTrigger,
} from "../types";

export function createEventHook<T = unknown>(): EventHookReturn<T> {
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

	const trigger: EventHookTrigger<T> = (...args) => {
		return Promise.all(
			Array.from(registrations.keys()).map((fn) => fn(...args)),
		);
	};

	return {
		on,
		off,
		trigger,
		clear,
	};
}
