// @vitest-environment node

import {
	createScope,
	disposeMolecule,
	disposeScope,
	disposeTrackedMolecules,
	molecule,
	mountMolecule,
	runWithScope,
	signal,
	unmountMolecule,
	watch,
} from "@sigrea/core";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import type {
	EventSourceLike,
	EventSourceWindowLike,
	UseEventSourceReturn,
} from "../types";
import { useEventSource } from "./index";

class FakeEventSource extends EventTarget implements EventSourceLike {
	static instances: FakeEventSource[] = [];
	static thrownError: unknown;

	readonly CONNECTING = 0 as const;
	readonly OPEN = 1 as const;
	readonly CLOSED = 2 as const;
	readonly url: string;
	readonly withCredentials: boolean;
	readyState: number = this.CONNECTING;
	closeCalls = 0;

	constructor(url: string | URL, init?: EventSourceInit) {
		super();

		if (FakeEventSource.thrownError !== undefined) {
			throw FakeEventSource.thrownError;
		}

		this.url = String(url);
		this.withCredentials = Boolean(init?.withCredentials);
		FakeEventSource.instances.push(this);
	}

	close(): void {
		this.readyState = this.CLOSED;
		this.closeCalls += 1;
	}

	emitError(readyState: number): Event {
		this.readyState = readyState;
		const event = new Event("error");
		this.dispatchEvent(event);
		return event;
	}

	emitMessage(data?: string, lastEventId = ""): void {
		this.dispatchEvent(
			new MessageEvent("message", {
				data,
				lastEventId,
			}),
		);
	}

	emitNamed(type: string, data?: string, lastEventId = ""): void {
		this.dispatchEvent(
			new MessageEvent(type, {
				data,
				lastEventId,
			}),
		);
	}

	emitOpen(): void {
		this.readyState = this.OPEN;
		this.dispatchEvent(new Event("open"));
	}
}

class FakeWindow
	extends EventTarget
	implements EventSourceWindowLike<FakeEventSource>
{
	readonly EventSource = FakeEventSource;
}

class UnsupportedWindow extends EventTarget {}

function latestSource(): FakeEventSource {
	const source = FakeEventSource.instances.at(-1);
	if (source === undefined) {
		throw new Error("EventSource was not created");
	}

	return source;
}

describe("useEventSource", () => {
	afterEach(() => {
		FakeEventSource.instances = [];
		FakeEventSource.thrownError = undefined;
		disposeTrackedMolecules();
	});

	it("does not use global EventSource when window is null", () => {
		const originalEventSource = globalThis.EventSource;
		Object.defineProperty(globalThis, "EventSource", {
			configurable: true,
			value: FakeEventSource,
		});

		try {
			const result = useEventSource("https://example.com/events", [], {
				window: null,
			});

			expect(result.isSupported.value).toBe(false);
			expect(result.status.value).toBe("CLOSED");
			expect(result.eventSource.value).toBeUndefined();
			expect(result.data.value).toBeUndefined();
			expect(result.event.value).toBeUndefined();
			expect(result.lastEventId.value).toBe("");
			expect(result.error.value).toBeNull();

			result.open();

			expect(FakeEventSource.instances).toHaveLength(0);

			result.stop();
		} finally {
			Object.defineProperty(globalThis, "EventSource", {
				configurable: true,
				value: originalEventSource,
			});
		}
	});

	it("keeps fallback values when EventSource is unsupported", () => {
		const result = useEventSource("https://example.com/events", [], {
			window: new UnsupportedWindow(),
		});

		expect(result.isSupported.value).toBe(false);
		expect(result.status.value).toBe("CLOSED");
		expect(result.eventSource.value).toBeUndefined();
		expect(FakeEventSource.instances).toHaveLength(0);

		result.stop();
	});

	it("opens immediately with credentials when supported", () => {
		const result = useEventSource("https://example.com/events", [], {
			window: new FakeWindow(),
			withCredentials: true,
		});
		const source = latestSource();

		expect(result.isSupported.value).toBe(true);
		expect(result.status.value).toBe("CONNECTING");
		expect(result.eventSource.value).toBe(source);
		expect(source.url).toBe("https://example.com/events");
		expect(source.withCredentials).toBe(true);

		result.stop();
	});

	it("waits for open when immediate is false", () => {
		const result = useEventSource("https://example.com/events", [], {
			immediate: false,
			window: new FakeWindow(),
		});

		expect(result.isSupported.value).toBe(true);
		expect(result.status.value).toBe("CLOSED");
		expect(FakeEventSource.instances).toHaveLength(0);

		result.open();

		expect(result.status.value).toBe("CONNECTING");
		expect(result.eventSource.value).toBe(latestSource());

		result.stop();
	});

	it("does not connect on URL changes before manual open", () => {
		const url = signal("https://example.com/one");
		const result = useEventSource(url, [], {
			immediate: false,
			window: new FakeWindow(),
		});

		url.value = "https://example.com/two";

		expect(result.isSupported.value).toBe(true);
		expect(result.status.value).toBe("CLOSED");
		expect(result.eventSource.value).toBeUndefined();
		expect(FakeEventSource.instances).toHaveLength(0);

		result.open();

		const first = latestSource();
		expect(first.url).toBe("https://example.com/two");

		url.value = "https://example.com/three";

		const second = latestSource();
		expect(FakeEventSource.instances).toHaveLength(2);
		expect(first.closeCalls).toBe(1);
		expect(second.url).toBe("https://example.com/three");

		result.stop();
	});

	it("opens initially when autoConnect is false", () => {
		const url = signal("https://example.com/one");
		const result = useEventSource(url, [], {
			autoConnect: false,
			window: new FakeWindow(),
		});
		const first = latestSource();

		expect(first.url).toBe("https://example.com/one");

		url.value = "https://example.com/two";

		expect(FakeEventSource.instances).toHaveLength(1);
		expect(first.closeCalls).toBe(0);
		expect(result.eventSource.value).toBe(first);

		result.open();

		const second = latestSource();
		expect(FakeEventSource.instances).toHaveLength(2);
		expect(first.closeCalls).toBe(1);
		expect(second.url).toBe("https://example.com/two");

		result.stop();
	});

	it("keeps URL changes manual when immediate and autoConnect are false", () => {
		const url = signal("https://example.com/one");
		const result = useEventSource(url, [], {
			autoConnect: false,
			immediate: false,
			window: new FakeWindow(),
		});

		url.value = "https://example.com/two";

		expect(FakeEventSource.instances).toHaveLength(0);
		expect(result.eventSource.value).toBeUndefined();

		result.open();

		const source = latestSource();
		expect(source.url).toBe("https://example.com/two");

		url.value = "https://example.com/three";

		expect(FakeEventSource.instances).toHaveLength(1);
		expect(source.closeCalls).toBe(0);
		expect(result.eventSource.value).toBe(source);

		result.stop();
	});

	it("tracks open, message, named event, serializer, and last event ID", () => {
		const result = useEventSource(
			"https://example.com/events",
			["notice", "update"] as const,
			{
				serializer: {
					read: (value) =>
						value === undefined ? undefined : { value: value.toUpperCase() },
				},
				window: new FakeWindow(),
			},
		);
		const source = latestSource();

		source.emitOpen();
		expect(result.status.value).toBe("OPEN");
		expect(result.error.value).toBeNull();

		source.emitMessage("ready", "1");
		expect(result.event.value).toBeUndefined();
		expect(result.data.value).toEqual({ value: "READY" });
		expect(result.lastEventId.value).toBe("1");

		source.emitNamed("notice", "changed", "2");
		expect(result.event.value).toBe("notice");
		expect(result.data.value).toEqual({ value: "CHANGED" });
		expect(result.lastEventId.value).toBe("2");

		source.emitNamed("ignored", "stale", "3");
		expect(result.event.value).toBe("notice");
		expect(result.data.value).toEqual({ value: "CHANGED" });
		expect(result.lastEventId.value).toBe("2");

		result.stop();
	});

	it("stores constructor errors without throwing", () => {
		const error = new Error("blocked");
		FakeEventSource.thrownError = error;

		const result = useEventSource("https://example.com/events", [], {
			window: new FakeWindow(),
		});

		expect(result.isSupported.value).toBe(true);
		expect(result.status.value).toBe("CLOSED");
		expect(result.error.value).toBe(error);
		expect(result.eventSource.value).toBeUndefined();

		result.stop();
	});

	it("reflects reconnecting and closed error states from readyState", () => {
		const result = useEventSource("https://example.com/events", [], {
			window: new FakeWindow(),
		});
		const source = latestSource();
		const reconnectingError = source.emitError(source.CONNECTING);

		expect(result.status.value).toBe("CONNECTING");
		expect(result.error.value).toBe(reconnectingError);
		expect(result.eventSource.value).toBe(source);
		expect(source.closeCalls).toBe(0);

		const closedError = source.emitError(source.CLOSED);

		expect(result.status.value).toBe("CLOSED");
		expect(result.error.value).toBe(closedError);
		expect(result.eventSource.value).toBeUndefined();
		expect(source.closeCalls).toBe(1);

		result.stop();
	});

	it("reopens on URL changes and ignores stale source events", () => {
		const url = signal<string | undefined>("https://example.com/one");
		const result = useEventSource(url, [], {
			window: new FakeWindow(),
		});
		const first = latestSource();

		first.emitMessage("one", "1");
		expect(result.data.value).toBe("one");

		url.value = "https://example.com/two";

		const second = latestSource();
		expect(second).not.toBe(first);
		expect(first.closeCalls).toBe(1);
		expect(second.url).toBe("https://example.com/two");

		first.emitMessage("stale", "stale");
		expect(result.data.value).toBe("one");
		expect(result.lastEventId.value).toBe("1");

		second.emitMessage("two", "2");
		expect(result.data.value).toBe("two");
		expect(result.lastEventId.value).toBe("2");

		url.value = undefined;

		expect(second.closeCalls).toBe(1);
		expect(result.status.value).toBe("CLOSED");
		expect(result.eventSource.value).toBeUndefined();

		result.stop();
	});

	it("does not auto-connect after manual close until open is called", () => {
		const url = signal("https://example.com/one");
		const result = useEventSource(url, [], {
			window: new FakeWindow(),
		});
		const first = latestSource();

		result.close();
		url.value = "https://example.com/two";

		expect(first.closeCalls).toBe(1);
		expect(FakeEventSource.instances).toHaveLength(1);
		expect(result.eventSource.value).toBeUndefined();

		result.open();

		const second = latestSource();
		expect(FakeEventSource.instances).toHaveLength(2);
		expect(second.url).toBe("https://example.com/two");

		result.stop();
	});

	it("closes the source and stops updates when the scope is disposed", () => {
		const scope = createScope();
		let result!: UseEventSourceReturn;

		runWithScope(scope, () => {
			result = useEventSource("https://example.com/events", [], {
				window: new FakeWindow(),
			});
		});

		const source = latestSource();
		disposeScope(scope);

		expect(source.closeCalls).toBe(1);
		expect(result.eventSource.value).toBeUndefined();

		source.emitMessage("late", "late");
		expect(result.data.value).toBeUndefined();
		expect(result.lastEventId.value).toBe("");

		result.open();
		expect(FakeEventSource.instances).toHaveLength(1);
	});

	it("closes a watch-acquired connection on unmount and reconnects on remount", () => {
		const url = signal("https://example.com/one");
		const create = molecule(() => ({
			stream: useEventSource(url, ["notice"], { window: new FakeWindow() }),
		}));
		const instance = create();
		try {
			mountMolecule(instance);
			const first = latestSource();
			const remove = vi.spyOn(first, "removeEventListener");
			first.emitMessage("initial", "1");
			unmountMolecule(instance);
			expect(first.closeCalls).toBe(1);
			expect(remove.mock.calls.map(([name]) => name)).toEqual([
				"open",
				"error",
				"message",
				"notice",
			]);
			expect(instance.stream.status.value).toBe("CLOSED");
			expect(instance.stream.eventSource.value).toBeUndefined();
			first.emitNamed("notice", "late", "2");
			expect(instance.stream.data.value).toBe("initial");
			url.value = "https://example.com/two";
			expect(FakeEventSource.instances).toHaveLength(1);

			mountMolecule(instance);
			const second = latestSource();
			expect(FakeEventSource.instances).toHaveLength(2);
			expect(second.url).toBe("https://example.com/two");
			second.emitNamed("notice", "new", "3");
			expect(instance.stream.data.value).toBe("new");
			disposeMolecule(instance);
			expect(second.closeCalls).toBe(1);
		} finally {
			disposeMolecule(instance);
		}
	});

	it("opens once per mount without reconnecting on URL changes when autoConnect is false", () => {
		const url = signal("https://example.com/one");
		const create = molecule(() => ({
			stream: useEventSource(url, [], {
				autoConnect: false,
				window: new FakeWindow(),
			}),
		}));
		const instance = create();
		try {
			mountMolecule(instance);
			const first = latestSource();
			url.value = "https://example.com/two";
			expect(first.closeCalls).toBe(0);
			expect(FakeEventSource.instances).toHaveLength(1);

			unmountMolecule(instance);
			expect(first.closeCalls).toBe(1);
			mountMolecule(instance);
			expect(FakeEventSource.instances).toHaveLength(2);
			expect(latestSource().url).toBe("https://example.com/two");
		} finally {
			disposeMolecule(instance);
		}
	});

	it("leaves a manually replaced connection open until it is closed or disposed", () => {
		const create = molecule(() => ({
			stream: useEventSource("https://example.com/events", [], {
				window: new FakeWindow(),
			}),
		}));
		const instance = create();
		try {
			mountMolecule(instance);
			const first = latestSource();
			instance.stream.open();
			const manual = latestSource();
			expect(first.closeCalls).toBe(1);
			unmountMolecule(instance);
			expect(manual.closeCalls).toBe(0);
			expect(instance.stream.eventSource.value).toBe(manual);

			disposeMolecule(instance);
			expect(manual.closeCalls).toBe(1);
		} finally {
			disposeMolecule(instance);
		}
	});

	it("removes listeners when a synchronous observer closes a newly published source", () => {
		const result = useEventSource("https://example.com/events", [], {
			immediate: false,
			window: new FakeWindow(),
		});
		const remove = vi.spyOn(FakeEventSource.prototype, "removeEventListener");
		const stopWatch = watch(
			result.eventSource,
			(source) => {
				if (source !== undefined) {
					result.close();
				}
			},
			{ flush: "sync" },
		);

		try {
			result.open();
			expect(latestSource().closeCalls).toBe(1);
			expect(result.eventSource.value).toBeUndefined();
			expect(result.status.value).toBe("CLOSED");
			expect(remove.mock.calls.map(([name]) => name)).toEqual([
				"open",
				"error",
				"message",
			]);
		} finally {
			stopWatch();
			result.stop();
			remove.mockRestore();
		}
	});
});
