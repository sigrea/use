import {
	getCurrentScope,
	onUnmount,
	readonly,
	signal,
	watch,
} from "@sigrea/core";

import { defaultWindow, resolveTarget, resolveValue } from "../../shared";
import { tryOnScopeDispose } from "../tryOnScopeDispose";
import type {
	EventSourceLike,
	EventSourceWindowLike,
	MaybeTarget,
	MaybeValue,
	UseEventSourceOptions,
	UseEventSourceReturn,
	UseEventSourceSerializer,
	UseEventSourceStatus,
} from "../types";

const OPEN = 1;
const CLOSED = 2;

const defaultSerializer = {
	read: (value?: string) => value,
} satisfies UseEventSourceSerializer<string>;

function isEventSourceSupported<TEventSource extends EventSourceLike>(
	window: EventSourceWindowLike<TEventSource> | null | undefined,
): window is EventSourceWindowLike<TEventSource> & {
	EventSource: NonNullable<EventSourceWindowLike<TEventSource>["EventSource"]>;
} {
	return typeof window?.EventSource === "function";
}

function toStatus(source: EventSourceLike): UseEventSourceStatus {
	if (source.readyState === OPEN) {
		return "OPEN";
	}
	if (source.readyState === CLOSED) {
		return "CLOSED";
	}

	return "CONNECTING";
}

/**
 * Reactive EventSource connection controls.
 */
export function useEventSource<
	Events extends readonly string[] = readonly string[],
	Data = string,
	TEventSource extends EventSourceLike = EventSourceLike,
	TWindow extends EventSourceWindowLike<TEventSource> =
		EventSourceWindowLike<TEventSource>,
>(
	url: MaybeValue<string | URL | null | undefined>,
	events: Events = [] as unknown as Events,
	options: UseEventSourceOptions<Data, TEventSource, TWindow> = {},
): UseEventSourceReturn<Events, Data, TEventSource> {
	const windowTarget: MaybeTarget<TWindow> | undefined =
		"window" in options && options.window !== undefined
			? options.window
			: (defaultWindow as MaybeTarget<TWindow> | undefined);
	const withCredentials = options.withCredentials ?? false;
	const immediate = options.immediate ?? true;
	const autoConnect = options.autoConnect ?? true;
	const serializer = (options.serializer ??
		defaultSerializer) as UseEventSourceSerializer<Data>;
	const isSupported = signal(false);
	const eventSource = signal<TEventSource | undefined>(undefined);
	const event = signal<Events[number] | undefined>(undefined);
	const data = signal<Data | undefined>(undefined);
	const status = signal<UseEventSourceStatus>("CLOSED");
	const error = signal<unknown | null>(null);
	const lastEventId = signal("");
	let eventCleanups: Array<() => void> = [];
	let explicitlyClosed = false;
	let autoConnectEnabled = immediate;
	let stopped = false;
	let watchedSource: TEventSource | undefined;

	const currentWindow = () =>
		windowTarget === undefined
			? undefined
			: resolveTarget<TWindow>(windowTarget);
	const syncSupport = (window: TWindow | null | undefined) => {
		isSupported.value = isEventSourceSupported(window);
	};
	const releaseSource = (
		source: TEventSource | undefined,
		cleanups: Array<() => void>,
	) => {
		try {
			for (const cleanup of cleanups) {
				cleanup();
			}
		} finally {
			source?.close();
		}
	};
	const closeCurrentSource = () => {
		const currentSource = eventSource.peek();
		const cleanups = eventCleanups;
		eventCleanups = [];
		watchedSource = undefined;

		try {
			eventSource.value = undefined;
		} finally {
			releaseSource(currentSource, cleanups);
		}
		if (eventSource.peek() === undefined) {
			status.value = "CLOSED";
		}
	};
	const readMessage = (messageEvent: MessageEvent) => {
		data.value = serializer.read(messageEvent.data);
		lastEventId.value = messageEvent.lastEventId;
	};
	const bindSourceEvents = (
		source: TEventSource,
		cleanups: Array<() => void>,
	) => {
		const bind = (name: string, listener: (event: Event) => void) => {
			source.addEventListener(name, listener, { passive: true });
			cleanups.push(() => source.removeEventListener(name, listener));
		};
		bind("open", () => {
			if (eventSource.value !== source || stopped) {
				return;
			}

			status.value = "OPEN";
			error.value = null;
		});
		bind("error", (sourceError) => {
			if (eventSource.value !== source || stopped) {
				return;
			}

			status.value = toStatus(source);
			error.value = sourceError;

			if (source.readyState === CLOSED) {
				closeCurrentSource();
			}
		});
		bind("message", (sourceEvent) => {
			if (eventSource.value !== source || stopped) {
				return;
			}

			event.value = undefined;
			readMessage(sourceEvent as MessageEvent);
		});

		for (const eventName of new Set(events)) {
			if (eventName === "message") {
				continue;
			}

			bind(eventName, (sourceEvent) => {
				if (eventSource.value !== source || stopped) {
					return;
				}

				event.value = eventName;
				readMessage(sourceEvent as MessageEvent);
			});
		}
	};
	function connect(automatic = false) {
		if (stopped || explicitlyClosed) {
			return;
		}

		const window = currentWindow();
		const nextUrl = resolveValue(url);
		syncSupport(window);

		if (
			nextUrl === null ||
			nextUrl === undefined ||
			!isEventSourceSupported(window)
		) {
			closeCurrentSource();
			return;
		}

		closeCurrentSource();

		let nextSource: TEventSource | undefined;
		const cleanups: Array<() => void> = [];
		try {
			nextSource = new window.EventSource(nextUrl, {
				withCredentials,
			});
			bindSourceEvents(nextSource, cleanups);
		} catch (caughtError) {
			releaseSource(nextSource, cleanups);
			error.value = caughtError;
			return;
		}

		eventCleanups = cleanups;
		if (automatic) {
			watchedSource = nextSource;
		}
		eventSource.value = nextSource;
		if (eventSource.peek() === nextSource) {
			error.value = null;
			status.value = toStatus(nextSource);
		}
	}

	const open = () => {
		if (stopped) {
			return;
		}

		explicitlyClosed = false;
		autoConnectEnabled = true;
		connect();
	};
	const close = () => {
		explicitlyClosed = true;
		autoConnectEnabled = false;
		closeCurrentSource();
	};
	const stopWatch = watch(
		() => ({
			url: resolveValue(url),
			window: currentWindow(),
		}),
		({ url: nextUrl, window }, previous) => {
			syncSupport(window);

			if (
				nextUrl === null ||
				nextUrl === undefined ||
				!isEventSourceSupported(window)
			) {
				closeCurrentSource();
				return;
			}

			if (
				explicitlyClosed ||
				!autoConnectEnabled ||
				(previous === undefined
					? eventSource.peek() !== undefined
					: !autoConnect)
			) {
				return;
			}

			connect(true);
		},
		{ immediate: true, flush: "sync" },
	);
	if (getCurrentScope() !== undefined) {
		onUnmount(() => {
			if (watchedSource !== undefined && eventSource.peek() === watchedSource) {
				closeCurrentSource();
			}
		});
	}
	const stop = () => {
		if (stopped) {
			return;
		}

		stopped = true;
		stopWatch();
		close();
	};

	tryOnScopeDispose(stop);

	return {
		data: readonly(data),
		status: readonly(status),
		event: readonly(event),
		error: readonly(error),
		eventSource: readonly(eventSource),
		lastEventId: readonly(lastEventId),
		isSupported: readonly(isSupported),
		open,
		close,
		stop,
	};
}
