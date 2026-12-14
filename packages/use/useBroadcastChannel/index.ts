import { computed, readonly, signal, watch } from "@sigrea/core";

import { defaultWindow, resolveTarget, resolveValue } from "../../shared";
import type {
	BroadcastChannelLike,
	BroadcastChannelWindowLike,
	MaybeTarget,
	UseBroadcastChannelOptions,
	UseBroadcastChannelReturn,
} from "../types";

function isBroadcastChannelSupported(
	windowTarget: BroadcastChannelWindowLike | null | undefined,
): windowTarget is BroadcastChannelWindowLike & {
	BroadcastChannel: { new (name: string): BroadcastChannelLike };
} {
	return typeof windowTarget?.BroadcastChannel === "function";
}

/**
 * Reactive BroadcastChannel.
 */
export function useBroadcastChannel<Data = unknown, Payload = Data>(
	options: UseBroadcastChannelOptions,
): UseBroadcastChannelReturn<Data, Payload> {
	const windowTarget =
		"window" in options && options.window !== undefined
			? options.window
			: (defaultWindow as MaybeTarget<BroadcastChannelWindowLike> | undefined);
	const isSupported = signal(false);
	const channel = signal<BroadcastChannelLike | undefined>(undefined);
	const data = signal<Data | undefined>(undefined);
	const error = signal<unknown | null>(null);
	let closeConnection: (() => void) | undefined;
	let manuallyClosed = false;

	const currentWindow = () =>
		windowTarget === undefined
			? undefined
			: resolveTarget<BroadcastChannelWindowLike>(windowTarget);
	const stopWatch = watch(
		() => ({
			name: resolveValue(options.name),
			window: currentWindow(),
		}),
		({ name, window }, _previous, onCleanup) => {
			let active = true;
			let release: (() => void) | undefined;
			const closeRun = () => {
				if (!active) return;
				active = false;
				try {
					release?.();
				} finally {
					if (closeConnection === closeRun) {
						closeConnection = undefined;
						channel.value = undefined;
					}
				}
			};
			onCleanup(closeRun);
			if (!active) return;

			const supported = isBroadcastChannelSupported(window);
			if (!supported || manuallyClosed) {
				isSupported.value = supported;
				if (active && !manuallyClosed) error.value = null;
				return;
			}
			error.value = null;
			if (!active || manuallyClosed) return;

			let next: BroadcastChannelLike;
			try {
				next = new window.BroadcastChannel(name);
			} catch (caughtError) {
				if (active) error.value = caughtError;
				if (active) isSupported.value = false;
				return;
			}
			if (!active || manuallyClosed) {
				next.close();
				return;
			}

			const onMessage = (event: Event) => {
				if (active) data.value = (event as MessageEvent<Data>).data;
			};
			const onMessageError = (event: Event) => {
				if (active) error.value = event;
			};
			const disconnect = () => {
				next.removeEventListener("message", onMessage);
				next.removeEventListener("messageerror", onMessageError);
				next.close();
			};
			try {
				next.addEventListener("message", onMessage, { passive: true });
				next.addEventListener("messageerror", onMessageError, {
					passive: true,
				});
			} catch (caughtError) {
				disconnect();
				throw caughtError;
			}
			if (!active || manuallyClosed) {
				disconnect();
				return;
			}

			release = disconnect;
			closeConnection = closeRun;
			isSupported.value = true;
			// Publishing support can synchronously close or replace this connection.
			if (active) channel.value = next;
		},
		{ immediate: true, flush: "sync" },
	);

	return {
		isSupported: readonly(isSupported),
		isClosed: readonly(computed(() => channel.value === undefined)),
		channel: readonly(channel),
		data: readonly(data),
		error: readonly(error),
		postMessage(payload) {
			channel.value?.postMessage(payload);
		},
		close() {
			manuallyClosed = true;
			closeConnection?.();
		},
		stop() {
			manuallyClosed = true;
			stopWatch();
		},
	};
}
