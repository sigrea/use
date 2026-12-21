import { getCurrentScope, onDispose } from "@sigrea/core";

import type {
	EventBusIdentifier,
	EventBusListener,
	EventHookArgs,
	UseEventBusReturn,
} from "../types";
import { type Registrations, events } from "./internal";

const onceListeners = new Map<
	EventBusIdentifier,
	WeakMap<EventBusListener, Set<EventBusListener>>
>();

function getListeners<T>(
	key: EventBusIdentifier<T>,
): Registrations<T> | undefined {
	return events.get(key) as Registrations<T> | undefined;
}

function setListeners<T>(
	key: EventBusIdentifier<T>,
	listeners: Registrations<T>,
): void {
	events.set(key, listeners as Registrations);
}

function getOnceListeners<T>(
	key: EventBusIdentifier<T>,
): WeakMap<EventBusListener<T>, Set<EventBusListener<T>>> | undefined {
	return onceListeners.get(key) as
		| WeakMap<EventBusListener<T>, Set<EventBusListener<T>>>
		| undefined;
}

function ensureOnceListeners<T>(
	key: EventBusIdentifier<T>,
): WeakMap<EventBusListener<T>, Set<EventBusListener<T>>> {
	const listeners =
		getOnceListeners<T>(key) ??
		new WeakMap<EventBusListener<T>, Set<EventBusListener<T>>>();
	onceListeners.set(
		key,
		listeners as WeakMap<EventBusListener, Set<EventBusListener>>,
	);
	return listeners;
}

function removeOnceWrapper<T>(
	key: EventBusIdentifier<T>,
	listener: EventBusListener<T>,
	wrapper: EventBusListener<T>,
): void {
	const listeners = getOnceListeners<T>(key);
	const wrappers = listeners?.get(listener);
	if (wrappers === undefined) {
		return;
	}

	wrappers.delete(wrapper);
	if (wrappers.size === 0) {
		listeners?.delete(listener);
	}
}

export function useEventBus<T = unknown>(
	key: EventBusIdentifier<T>,
): UseEventBusReturn<T> {
	const reset = () => {
		for (const owners of getListeners(key)?.values() ?? []) {
			for (const dispose of owners) {
				dispose();
			}
		}
	};

	const off = (listener: EventBusListener<T>) => {
		const listeners = getListeners<T>(key);
		if (listeners === undefined) {
			return;
		}

		for (const dispose of listeners.get(listener) ?? []) {
			dispose();
		}
		for (const wrapper of getOnceListeners<T>(key)?.get(listener) ?? []) {
			for (const dispose of listeners.get(wrapper) ?? []) {
				dispose();
			}
		}
	};

	const register = (listener: EventBusListener<T>, onRemove?: () => void) => {
		const listeners: Registrations<T> = getListeners(key) ?? new Map();
		const owners = listeners.get(listener) ?? new Set<() => void>();
		let detach: (() => void) | undefined;
		const dispose = () => {
			if (!owners.delete(dispose)) {
				return;
			}
			detach?.();
			detach = undefined;
			onRemove?.();
			if (owners.size === 0) {
				listeners.delete(listener);
			}
			if (listeners.size === 0 && getListeners(key) === listeners) {
				events.delete(key);
				onceListeners.delete(key);
			}
		};
		owners.add(dispose);
		listeners.set(listener, owners);
		setListeners(key, listeners);

		const scope = getCurrentScope();
		if (scope !== undefined) {
			detach = onDispose(dispose, scope);
		}
		return { off: dispose };
	};
	const on = (listener: EventBusListener<T>) => register(listener);

	const once = (listener: EventBusListener<T>) => {
		const onceListener: EventBusListener<T> = (...args) => {
			off(onceListener);
			return listener(...args);
		};
		const listeners = ensureOnceListeners<T>(key);
		const wrappers = listeners.get(listener) ?? new Set<EventBusListener<T>>();
		wrappers.add(onceListener);
		listeners.set(listener, wrappers);

		return register(onceListener, () =>
			removeOnceWrapper(key, listener, onceListener),
		);
	};

	const emit = (...args: EventHookArgs<T>) => {
		const listeners = getListeners<T>(key);
		if (listeners === undefined) {
			return Promise.resolve([]);
		}

		const snapshot = Array.from(listeners.keys());
		return Promise.all(snapshot.map((listener) => listener(...args)));
	};

	return {
		on,
		once,
		off,
		emit,
		reset,
	};
}
