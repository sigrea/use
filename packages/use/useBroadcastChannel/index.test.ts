import {
	disposeMolecule,
	molecule,
	mountMolecule,
	signal,
	unmountMolecule,
	watch,
} from "@sigrea/core";
import { describe, expect, it, vi } from "vite-plus/test";

import type {
	BroadcastChannelLike,
	BroadcastChannelWindowLike,
} from "../types";
import { useBroadcastChannel } from "./index";

class FakeBroadcastChannel extends EventTarget implements BroadcastChannelLike {
	static instances: FakeBroadcastChannel[] = [];

	closed = false;
	messages: unknown[] = [];

	constructor(readonly name: string) {
		super();
		FakeBroadcastChannel.instances.push(this);
	}

	close(): void {
		this.closed = true;
	}

	postMessage(message: unknown): void {
		this.messages.push(message);
	}

	dispatchMessage(data: unknown): void {
		this.dispatchEvent(new MessageEvent("message", { data }));
	}
}

function createWindow(): BroadcastChannelWindowLike {
	return {
		BroadcastChannel: FakeBroadcastChannel,
	} as unknown as BroadcastChannelWindowLike;
}

describe("useBroadcastChannel", () => {
	it("uses fallback values without BroadcastChannel support", () => {
		const result = useBroadcastChannel<string, string>({
			name: "fallback",
			window: null,
		});

		expect(result.isSupported.value).toBe(false);
		expect(result.isClosed.value).toBe(true);
		expect(result.channel.value).toBeUndefined();
		expect(result.data.value).toBeUndefined();
		expect(result.error.value).toBeNull();

		result.postMessage("hello");
		result.close();
		result.stop();
	});

	it("opens a channel and posts messages", () => {
		FakeBroadcastChannel.instances = [];
		const result = useBroadcastChannel<string, string>({
			name: "sigrea",
			window: createWindow(),
		});
		const channel = result.channel.value as FakeBroadcastChannel;

		expect(result.isSupported.value).toBe(true);
		expect(result.isClosed.value).toBe(false);
		expect(channel.name).toBe("sigrea");

		result.postMessage("hello");
		expect(channel.messages).toEqual(["hello"]);

		channel.dispatchMessage("ready");
		expect(result.data.value).toBe("ready");
		result.stop();
	});

	it("stores messageerror events", () => {
		const result = useBroadcastChannel({
			name: "sigrea",
			window: createWindow(),
		});
		const channel = result.channel.value as FakeBroadcastChannel;
		const event = new MessageEvent("messageerror", { data: "bad" });

		channel.dispatchEvent(event);

		expect(result.error.value).toBe(event);
		result.stop();
	});

	it("stores construction errors without throwing", () => {
		FakeBroadcastChannel.instances = [];
		const constructionError = new DOMException(
			"Cannot create BroadcastChannel in this origin",
			"SecurityError",
		);
		const ThrowingBroadcastChannel = class {
			constructor() {
				throw constructionError;
			}
		};
		const windowTarget = signal<BroadcastChannelWindowLike>({
			BroadcastChannel: ThrowingBroadcastChannel,
		} as unknown as BroadcastChannelWindowLike);
		const result = useBroadcastChannel({
			name: "sigrea",
			window: windowTarget,
		});

		expect(result.isSupported.value).toBe(false);
		expect(result.isClosed.value).toBe(true);
		expect(result.channel.value).toBeUndefined();
		expect(result.error.value).toBe(constructionError);

		windowTarget.value = createWindow();

		expect(result.isSupported.value).toBe(true);
		expect(result.isClosed.value).toBe(false);
		expect(result.channel.value).toBeInstanceOf(FakeBroadcastChannel);
		expect(result.error.value).toBeNull();
		result.stop();
	});

	it("closes the current channel when reopening fails", () => {
		FakeBroadcastChannel.instances = [];
		const constructionError = new DOMException(
			"Cannot create BroadcastChannel in this origin",
			"SecurityError",
		);
		class ConditionalBroadcastChannel extends FakeBroadcastChannel {
			constructor(name: string) {
				if (name === "second") {
					throw constructionError;
				}

				super(name);
			}
		}
		const name = signal("first");
		const result = useBroadcastChannel<string, string>({
			name,
			window: {
				BroadcastChannel: ConditionalBroadcastChannel,
			} as unknown as BroadcastChannelWindowLike,
		});
		const first = result.channel.value as FakeBroadcastChannel;

		name.value = "second";

		expect(first.closed).toBe(true);
		expect(result.isSupported.value).toBe(false);
		expect(result.isClosed.value).toBe(true);
		expect(result.channel.value).toBeUndefined();
		expect(result.error.value).toBe(constructionError);

		first.dispatchMessage("old");
		expect(result.data.value).toBeUndefined();

		name.value = "third";
		const third = result.channel.value as FakeBroadcastChannel;

		expect(result.isSupported.value).toBe(true);
		expect(result.isClosed.value).toBe(false);
		expect(result.error.value).toBeNull();
		expect(third.name).toBe("third");
		expect(FakeBroadcastChannel.instances).toHaveLength(2);
		result.stop();
	});

	it("reports lack of support if a construction error watcher closes the channel", () => {
		const name = signal("first");
		const constructionError = new DOMException("Cannot open", "SecurityError");
		class ConditionalChannel extends FakeBroadcastChannel {
			constructor(name: string) {
				if (name === "second") throw constructionError;
				super(name);
			}
		}
		const result = useBroadcastChannel({
			name,
			window: {
				BroadcastChannel: ConditionalChannel,
			} as unknown as BroadcastChannelWindowLike,
		});
		const stopWatching = watch(result.error, () => result.close(), {
			flush: "sync",
		});
		try {
			name.value = "second";
			expect(result.error.value).toBe(constructionError);
			expect(result.isSupported.value).toBe(false);
			expect(result.channel.value).toBeUndefined();
		} finally {
			stopWatching();
			result.stop();
		}
	});

	it("closes the current channel", () => {
		const result = useBroadcastChannel({
			name: "sigrea",
			window: createWindow(),
		});
		const channel = result.channel.value as FakeBroadcastChannel;

		result.close();

		expect(channel.closed).toBe(true);
		expect(result.isClosed.value).toBe(true);
		expect(result.channel.value).toBeUndefined();
	});

	it("does not reopen after close", () => {
		FakeBroadcastChannel.instances = [];
		const name = signal("first");
		const result = useBroadcastChannel({
			name,
			window: createWindow(),
		});
		const first = result.channel.value as FakeBroadcastChannel;

		result.close();
		name.value = "second";

		expect(first.closed).toBe(true);
		expect(result.channel.value).toBeUndefined();
		expect(FakeBroadcastChannel.instances).toHaveLength(1);
		result.stop();
	});

	it("reopens the channel when the name changes", () => {
		FakeBroadcastChannel.instances = [];
		const name = signal("first");
		const result = useBroadcastChannel<string, string>({
			name,
			window: createWindow(),
		});
		const first = result.channel.value as FakeBroadcastChannel;

		name.value = "second";
		const second = result.channel.value as FakeBroadcastChannel;

		expect(first.closed).toBe(true);
		expect(second).not.toBe(first);
		expect(second.name).toBe("second");

		first.dispatchMessage("old");
		expect(result.data.value).toBeUndefined();

		second.dispatchMessage("new");
		expect(result.data.value).toBe("new");
		result.stop();
	});

	it("reacts to window support changes", () => {
		const windowTarget = signal<BroadcastChannelWindowLike | undefined>(
			undefined,
		);
		const result = useBroadcastChannel({
			name: "sigrea",
			window: windowTarget,
		});

		expect(result.isSupported.value).toBe(false);
		expect(result.channel.value).toBeUndefined();

		windowTarget.value = createWindow();
		expect(result.isSupported.value).toBe(true);
		expect(result.channel.value).toBeInstanceOf(FakeBroadcastChannel);

		windowTarget.value = undefined;
		expect(result.isSupported.value).toBe(false);
		expect(result.channel.value).toBeUndefined();
		result.stop();
	});

	it("stops watching and closes the channel", () => {
		const name = signal("first");
		const result = useBroadcastChannel({
			name,
			window: createWindow(),
		});
		const first = result.channel.value as FakeBroadcastChannel;

		result.stop();
		name.value = "second";

		expect(first.closed).toBe(true);
		expect(result.channel.value).toBeUndefined();
		expect(result.isClosed.value).toBe(true);
	});

	it("closes the mounted channel and reopens it when the molecule remounts", () => {
		const name = signal("first");
		const instance = molecule(() => ({
			channel: useBroadcastChannel({ name, window: createWindow() }),
		}))();
		const result = instance.channel;

		try {
			expect(result.channel.value).toBeUndefined();
			mountMolecule(instance);
			const first = result.channel.value as FakeBroadcastChannel;
			expect(first.name).toBe("first");
			const closeFirst = vi.spyOn(first, "close");

			unmountMolecule(instance);
			expect(closeFirst).toHaveBeenCalledTimes(1);
			expect(result.channel.value).toBeUndefined();
			expect(result.isClosed.value).toBe(true);
			first.dispatchMessage("old");
			expect(result.data.value).toBeUndefined();

			mountMolecule(instance);
			const second = result.channel.value as FakeBroadcastChannel;
			expect(second).not.toBe(first);
			expect(second.name).toBe("first");
			second.dispatchMessage("new");
			expect(result.data.value).toBe("new");
			result.close();
			unmountMolecule(instance);
			mountMolecule(instance);
			expect(second.closed).toBe(true);
			expect(result.channel.value).toBeUndefined();
		} finally {
			disposeMolecule(instance);
		}
	});

	it("does not leave listeners when a watcher closes a newly published channel", () => {
		const name = signal("first");
		const result = useBroadcastChannel({ name, window: createWindow() });
		let replacement: FakeBroadcastChannel | undefined;
		const stopWatching = watch(
			result.channel,
			(next) => {
				if (next?.name === "second") {
					replacement = next as FakeBroadcastChannel;
					result.close();
				}
			},
			{ flush: "sync" },
		);

		try {
			name.value = "second";
			expect(replacement?.closed).toBe(true);
			expect(result.channel.value).toBeUndefined();
			expect(result.isClosed.value).toBe(true);
			replacement?.dispatchMessage("old");
			expect(result.data.value).toBeUndefined();
		} finally {
			stopWatching();
			result.stop();
		}
	});

	it("attaches listeners immediately when an unrelated molecule setup changes the name", () => {
		const name = signal("first");
		const result = useBroadcastChannel({ name, window: createWindow() });
		const Other = molecule(() => {
			name.value = "second";
			return {};
		});
		const other = Other();
		try {
			const next = result.channel.value as FakeBroadcastChannel;
			expect(next.name).toBe("second");
			next.dispatchMessage("now");
			expect(result.data.value).toBe("now");
		} finally {
			disposeMolecule(other);
			result.stop();
		}
	});
});
