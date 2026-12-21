import { disposeTrackedMolecules, signal, watch } from "@sigrea/core";
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vite-plus/test";

import type { UseInfiniteScrollWindowLike } from "../types";
import { useInfiniteScroll } from "./index";

class FakeIntersectionObserver implements IntersectionObserver {
	static instances: FakeIntersectionObserver[] = [];

	readonly root: Element | Document | null;
	readonly rootMargin: string;
	readonly delay = 0;
	readonly scrollMargin = "0px";
	readonly trackVisibility = false;
	readonly thresholds: readonly number[];
	readonly observed = new Set<Element>();

	constructor(
		private readonly callback: IntersectionObserverCallback,
		readonly options: IntersectionObserverInit = {},
	) {
		this.root = options.root ?? null;
		this.rootMargin = options.rootMargin ?? "0px";
		const threshold = options.threshold ?? 0;
		this.thresholds = Array.isArray(threshold) ? threshold : [threshold];
		FakeIntersectionObserver.instances.push(this);
	}

	disconnect(): void {
		this.observed.clear();
	}

	observe(target: Element): void {
		this.observed.add(target);
	}

	takeRecords(): IntersectionObserverEntry[] {
		return [];
	}

	unobserve(target: Element): void {
		this.observed.delete(target);
	}

	emit(target: Element, isIntersecting: boolean): void {
		if (!this.observed.has(target)) {
			return;
		}

		this.callback(
			[
				{
					boundingClientRect: {} as DOMRectReadOnly,
					intersectionRatio: isIntersecting ? 1 : 0,
					intersectionRect: {} as DOMRectReadOnly,
					isIntersecting,
					rootBounds: null,
					target,
					time: Date.now(),
				} as IntersectionObserverEntry,
			],
			this,
		);
	}
}

class FakeWindow extends EventTarget implements UseInfiniteScrollWindowLike {
	readonly document = document;
	readonly navigator = navigator;
	readonly IntersectionObserver =
		FakeIntersectionObserver as typeof IntersectionObserver;

	getComputedStyle(element: Element): CSSStyleDeclaration {
		return (element as HTMLElement).dataset as unknown as Pick<
			CSSStyleDeclaration,
			"direction" | "display" | "flexDirection"
		> as CSSStyleDeclaration;
	}
}

interface ScrollMetrics {
	clientHeight?: number;
	clientWidth?: number;
	scrollHeight?: number;
	scrollLeft?: number;
	scrollTop?: number;
	scrollWidth?: number;
}

function createScrollElement(metrics: ScrollMetrics = {}): HTMLElement {
	const element = document.createElement("div");
	setMetrics(element, metrics);
	document.body.append(element);

	return element;
}

function setMetrics(element: HTMLElement, metrics: ScrollMetrics): void {
	for (const [key, value] of Object.entries(metrics)) {
		Object.defineProperty(element, key, {
			configurable: true,
			value,
			writable: true,
		});
	}
}

function latestObserver(): FakeIntersectionObserver {
	const observer = FakeIntersectionObserver.instances.at(-1);
	if (observer === undefined) {
		throw new Error("IntersectionObserver was not created");
	}

	return observer;
}

async function flushAsync(): Promise<void> {
	await Promise.resolve();
	await vi.runOnlyPendingTimersAsync();
	await Promise.resolve();
	await Promise.resolve();
	await Promise.resolve();
}

describe("useInfiniteScroll", () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	afterEach(() => {
		FakeIntersectionObserver.instances = [];
		document.body.innerHTML = "";
		disposeTrackedMolecules();
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	it("loads when the visible target reaches the configured distance", async () => {
		const element = createScrollElement({
			clientHeight: 100,
			clientWidth: 100,
			scrollHeight: 200,
			scrollTop: 84,
			scrollWidth: 100,
		});
		let loaded = false;
		const onLoadMore = vi.fn(() => {
			loaded = true;
		});
		const infinite = useInfiniteScroll(element, onLoadMore, {
			canLoadMore: () => !loaded,
			distance: 16,
			interval: 0,
			window: new FakeWindow(),
		});

		expect(onLoadMore).not.toHaveBeenCalled();

		latestObserver().emit(element, true);
		await flushAsync();

		expect(onLoadMore).toHaveBeenCalledTimes(1);
		expect(infinite.isLoading.value).toBe(false);
		expect(infinite.error.value).toBeUndefined();

		infinite.stop();
	});

	it("passes measured scroll state to the loader", async () => {
		const element = createScrollElement({
			clientHeight: 100,
			clientWidth: 50,
			scrollHeight: 200,
			scrollTop: 100,
			scrollWidth: 150,
		});
		const onLoadMore = vi.fn();
		let loaded = false;
		const infinite = useInfiniteScroll(
			element,
			(state) => {
				loaded = true;
				onLoadMore({
					arrivedState: state.arrivedState.value,
					directions: state.directions.value,
					x: state.x.value,
					y: state.y.value,
				});
			},
			{ canLoadMore: () => !loaded, interval: 0, window: new FakeWindow() },
		);

		latestObserver().emit(element, true);
		await flushAsync();

		expect(onLoadMore).toHaveBeenCalledWith({
			arrivedState: {
				bottom: true,
				left: true,
				right: false,
				top: false,
			},
			directions: {
				bottom: false,
				left: false,
				right: false,
				top: false,
			},
			x: 0,
			y: 100,
		});

		infinite.stop();
	});

	it("does not start another load while one is pending", async () => {
		const element = createScrollElement({
			clientHeight: 100,
			scrollHeight: 200,
			scrollTop: 100,
		});
		let resolveLoad!: () => void;
		const pendingLoad = new Promise<void>((resolve) => {
			resolveLoad = resolve;
		});
		const onLoadMore = vi.fn(() => pendingLoad);
		const infinite = useInfiniteScroll(element, onLoadMore, {
			canLoadMore: () => onLoadMore.mock.calls.length === 0,
			interval: 0,
			window: new FakeWindow(),
		});

		latestObserver().emit(element, true);
		await Promise.resolve();
		element.dispatchEvent(new Event("scroll"));
		element.dispatchEvent(new Event("scroll"));

		expect(onLoadMore).toHaveBeenCalledTimes(1);
		expect(infinite.isLoading.value).toBe(true);

		resolveLoad();
		await flushAsync();

		expect(infinite.isLoading.value).toBe(false);
		infinite.stop();
	});

	it("keeps loading short content until canLoadMore returns false", async () => {
		const element = createScrollElement({
			clientHeight: 100,
			scrollHeight: 80,
		});
		let loaded = 0;
		const infinite = useInfiniteScroll(
			element,
			() => {
				loaded += 1;
			},
			{
				canLoadMore: () => loaded < 2,
				interval: 0,
				window: new FakeWindow(),
			},
		);

		latestObserver().emit(element, true);
		await flushAsync();
		await flushAsync();

		expect(loaded).toBe(2);
		infinite.stop();
	});

	it("supports top and right directions", async () => {
		const topElement = createScrollElement({
			clientHeight: 100,
			scrollHeight: 200,
			scrollTop: 100,
		});
		const rightElement = createScrollElement({
			clientWidth: 100,
			scrollLeft: 100,
			scrollWidth: 200,
		});
		topElement.dataset.display = "flex";
		topElement.dataset.flexDirection = "column-reverse";
		rightElement.dataset.display = "flex";
		const topLoad = vi.fn();
		const rightLoad = vi.fn();
		const window = new FakeWindow();
		const top = useInfiniteScroll(topElement, topLoad, {
			canLoadMore: () => topLoad.mock.calls.length === 0,
			direction: "top",
			interval: 0,
			window,
		});
		const right = useInfiniteScroll(rightElement, rightLoad, {
			canLoadMore: () => rightLoad.mock.calls.length === 0,
			direction: "right",
			interval: 0,
			window,
		});

		FakeIntersectionObserver.instances[0]?.emit(topElement, true);
		FakeIntersectionObserver.instances[1]?.emit(rightElement, true);
		await flushAsync();

		expect(topLoad).toHaveBeenCalledTimes(1);
		expect(rightLoad).toHaveBeenCalledTimes(1);

		top.stop();
		right.stop();
	});

	it("loads right direction at the visual right edge in RTL negative scrollLeft mode", async () => {
		const element = createScrollElement({
			clientWidth: 100,
			scrollLeft: -100,
			scrollWidth: 200,
		});
		element.dataset.direction = "rtl";
		const onLoadMore = vi.fn();
		const infinite = useInfiniteScroll(element, onLoadMore, {
			canLoadMore: () => onLoadMore.mock.calls.length === 0,
			direction: "right",
			distance: 0,
			interval: 0,
			window: new FakeWindow(),
		});

		latestObserver().emit(element, true);
		await flushAsync();

		expect(onLoadMore).not.toHaveBeenCalled();

		element.scrollLeft = 0;
		element.dispatchEvent(new Event("scroll"));
		await flushAsync();

		expect(onLoadMore).toHaveBeenCalledTimes(1);
		expect(onLoadMore.mock.calls[0]?.[0].arrivedState.value.left).toBe(false);
		expect(onLoadMore.mock.calls[0]?.[0].arrivedState.value.right).toBe(true);

		infinite.stop();
	});

	it("measures document targets through documentElement", async () => {
		const documentElement = document.documentElement;
		setMetrics(documentElement, {
			clientHeight: 100,
			scrollHeight: 200,
			scrollTop: 100,
		});
		const onLoadMore = vi.fn();
		const infinite = useInfiniteScroll(document, onLoadMore, {
			canLoadMore: () => onLoadMore.mock.calls.length === 0,
			interval: 0,
			window: new FakeWindow(),
		});

		latestObserver().emit(documentElement, true);
		await flushAsync();

		expect(onLoadMore).toHaveBeenCalledTimes(1);

		infinite.stop();
	});

	it("passes the resolved element to canLoadMore for document targets", async () => {
		const documentElement = document.documentElement;
		setMetrics(documentElement, {
			clientHeight: 100,
			scrollHeight: 200,
			scrollTop: 100,
		});
		const canLoadMore = vi.fn(() => true);
		const onLoadMore = vi.fn();
		const infinite = useInfiniteScroll(document, onLoadMore, {
			canLoadMore,
			interval: 0,
			window: new FakeWindow(),
		});

		latestObserver().emit(documentElement, true);
		await flushAsync();

		expect(canLoadMore).toHaveBeenCalledWith(documentElement);
		expect(canLoadMore).not.toHaveBeenCalledWith(document);
		expect(onLoadMore).toHaveBeenCalled();

		infinite.stop();
	});

	it("runs a trailing scroll check when throttle is enabled", async () => {
		const element = createScrollElement({
			clientHeight: 100,
			scrollHeight: 300,
			scrollTop: 0,
		});
		let loaded = false;
		const onLoadMore = vi.fn(() => {
			loaded = true;
		});
		const infinite = useInfiniteScroll(element, onLoadMore, {
			canLoadMore: () => !loaded,
			interval: 0,
			throttle: 100,
			window: new FakeWindow(),
		});

		latestObserver().emit(element, true);
		element.dispatchEvent(new Event("scroll"));
		element.scrollTop = 200;
		element.dispatchEvent(new Event("scroll"));

		expect(onLoadMore).not.toHaveBeenCalled();

		await vi.advanceTimersByTimeAsync(100);
		await flushAsync();

		expect(onLoadMore).toHaveBeenCalledTimes(1);

		infinite.stop();
	});

	it("waits for a new scroll after a failed load", async () => {
		const element = createScrollElement();
		const failure = new Error("load failed");
		const onLoadMore = vi
			.fn()
			.mockRejectedValueOnce(failure)
			.mockResolvedValue(undefined);
		const onError = vi.fn();
		const infinite = useInfiniteScroll(element, onLoadMore, {
			canLoadMore: () => onLoadMore.mock.calls.length < 2,
			onError,
			window: new FakeWindow(),
		});

		latestObserver().emit(element, true);
		await vi.advanceTimersByTimeAsync(200);

		expect(onLoadMore).toHaveBeenCalledOnce();
		expect(infinite.error.value).toBe(failure);
		expect(infinite.isLoading.value).toBe(false);
		expect(onError).toHaveBeenCalledExactlyOnceWith(failure);

		element.dispatchEvent(new Event("scroll"));
		await vi.advanceTimersByTimeAsync(100);
		expect(onLoadMore).toHaveBeenCalledTimes(2);
		expect(infinite.error.value).toBeUndefined();
		infinite.stop();
	});

	it("rechecks once after the interval if reset follows a failure", async () => {
		const element = createScrollElement();
		const failure = new Error("offline");
		const onLoadMore = vi.fn(() => {
			throw failure;
		});
		const infinite = useInfiniteScroll(element, onLoadMore, {
			canLoadMore: () => onLoadMore.mock.calls.length < 3,
			onError: vi.fn(),
			window: new FakeWindow(),
		});

		latestObserver().emit(element, true);
		await vi.advanceTimersByTimeAsync(0);
		expect(infinite.error.value).toBe(failure);
		expect(infinite.isLoading.value).toBe(false);

		infinite.reset();
		infinite.reset();
		await vi.advanceTimersByTimeAsync(99);
		expect(onLoadMore).toHaveBeenCalledOnce();
		await vi.advanceTimersByTimeAsync(1);
		expect(onLoadMore).toHaveBeenCalledTimes(2);
		await vi.advanceTimersByTimeAsync(200);
		expect(onLoadMore).toHaveBeenCalledTimes(2);
		infinite.stop();
	});

	it.each([0, 150])(
		"ignores scrolls during a failed load (throttle %i)",
		async (throttle) => {
			const element = createScrollElement();
			let reject!: (error: Error) => void;
			const pending = new Promise<void>((_, fail) => {
				reject = fail;
			});
			const onLoadMore = vi.fn(() => pending);
			const infinite = useInfiniteScroll(element, onLoadMore, {
				canLoadMore: () => onLoadMore.mock.calls.length < 2,
				onError: vi.fn(),
				throttle,
				window: new FakeWindow(),
			});

			latestObserver().emit(element, true);
			await Promise.resolve();
			element.dispatchEvent(new Event("scroll"));
			element.dispatchEvent(new Event("scroll"));
			reject(new Error("offline"));
			await vi.advanceTimersByTimeAsync(200);
			expect(onLoadMore).toHaveBeenCalledOnce();
			infinite.stop();
		},
	);

	it("loads a replacement target when the previous target's load fails", async () => {
		const target = signal(createScrollElement());
		let reject!: (error: Error) => void;
		const first = new Promise<void>((_, fail) => {
			reject = fail;
		});
		const onLoadMore = vi.fn().mockReturnValueOnce(first);
		const infinite = useInfiniteScroll(target, onLoadMore, {
			canLoadMore: () => onLoadMore.mock.calls.length < 2,
			onError: vi.fn(),
			window: new FakeWindow(),
		});

		latestObserver().emit(target.value, true);
		await Promise.resolve();
		target.value = createScrollElement();
		latestObserver().emit(target.value, true);
		reject(new Error("old target"));
		await vi.advanceTimersByTimeAsync(100);

		expect(onLoadMore).toHaveBeenCalledTimes(2);
		expect(infinite.error.value).toBeUndefined();
		infinite.stop();
	});

	it("does not carry a queued reset across a failed load", async () => {
		const element = createScrollElement();
		const onLoadMore = vi.fn(() => {
			throw new Error("offline");
		});
		const infinite = useInfiniteScroll(element, onLoadMore, {
			canLoadMore: () => onLoadMore.mock.calls.length < 2,
			onError: vi.fn(),
			window: new FakeWindow(),
		});
		latestObserver().emit(element, true);
		infinite.reset();
		await vi.advanceTimersByTimeAsync(200);
		expect(onLoadMore).toHaveBeenCalledOnce();
		infinite.stop();
	});

	it("does not retry when canLoadMore observes the end of a failed load", async () => {
		const element = createScrollElement();
		const onLoadMore = vi.fn().mockRejectedValue(new Error("offline"));
		let infinite: ReturnType<typeof useInfiniteScroll> | undefined;
		infinite = useInfiniteScroll(element, onLoadMore, {
			canLoadMore: () =>
				!infinite?.isLoading.value && onLoadMore.mock.calls.length < 3,
			onError: vi.fn(),
			window: new FakeWindow(),
		});

		latestObserver().emit(element, true);
		await vi.advanceTimersByTimeAsync(300);
		expect(onLoadMore).toHaveBeenCalledOnce();
		infinite.stop();
	});

	it("waits for both the interval and a successful load before filling the container", async () => {
		const element = createScrollElement();
		let finish!: () => void;
		const pending = new Promise<void>((resolve) => {
			finish = resolve;
		});
		const onLoadMore = vi.fn().mockReturnValueOnce(pending);
		const infinite = useInfiniteScroll(element, onLoadMore, {
			canLoadMore: () => onLoadMore.mock.calls.length < 3,
			window: new FakeWindow(),
		});

		latestObserver().emit(element, true);
		await vi.advanceTimersByTimeAsync(150);
		expect(onLoadMore).toHaveBeenCalledOnce();
		finish();
		await vi.advanceTimersByTimeAsync(0);
		expect(onLoadMore).toHaveBeenCalledTimes(2);
		await vi.advanceTimersByTimeAsync(99);
		expect(onLoadMore).toHaveBeenCalledTimes(2);
		await vi.advanceTimersByTimeAsync(1);
		expect(onLoadMore).toHaveBeenCalledTimes(3);
		infinite.stop();
		expect(vi.getTimerCount()).toBe(0);
	});

	it("does not start a queued load after stop", async () => {
		const element = createScrollElement();
		const onLoadMore = vi.fn();
		const infinite = useInfiniteScroll(element, onLoadMore, {
			window: new FakeWindow(),
		});

		latestObserver().emit(element, true);
		infinite.stop();
		await vi.advanceTimersByTimeAsync(0);

		expect(onLoadMore).not.toHaveBeenCalled();
		expect(infinite.isLoading.value).toBe(false);
		expect(vi.getTimerCount()).toBe(0);
	});

	it("prevents a second load from a synchronous loading watcher", async () => {
		const element = createScrollElement();
		const onLoadMore = vi.fn();
		const infinite = useInfiniteScroll(element, onLoadMore, {
			canLoadMore: () => onLoadMore.mock.calls.length === 0,
			window: new FakeWindow(),
		});
		const stop = watch(
			infinite.isLoading,
			(loading) => {
				if (loading) element.dispatchEvent(new Event("scroll"));
			},
			{ flush: "sync" },
		);

		latestObserver().emit(element, true);
		await vi.advanceTimersByTimeAsync(0);
		stop();
		infinite.stop();

		expect(onLoadMore).toHaveBeenCalledOnce();
		expect(vi.getTimerCount()).toBe(0);
	});

	it.each(["throws", "rejects"])(
		"preserves the load error when onError %s",
		async (mode) => {
			const element = createScrollElement();
			const failure = new Error("load failed");
			const callbackError = new Error("onError failed");
			const report = vi.fn();
			vi.stubGlobal("reportError", report);
			const onLoadMore = vi.fn().mockRejectedValue(failure);
			const infinite = useInfiniteScroll(element, onLoadMore, {
				canLoadMore: () => onLoadMore.mock.calls.length < 2,
				onError: () => {
					if (mode === "throws") throw callbackError;
					return Promise.reject(callbackError);
				},
				window: new FakeWindow(),
			});

			latestObserver().emit(element, true);
			await vi.advanceTimersByTimeAsync(100);

			expect(infinite.error.value).toBe(failure);
			expect(infinite.isLoading.value).toBe(false);
			expect(report).toHaveBeenCalledExactlyOnceWith(callbackError);
			infinite.stop();
		},
	);

	it("does not use the global IntersectionObserver when window is null", async () => {
		const element = createScrollElement({
			clientHeight: 100,
			scrollHeight: 200,
			scrollTop: 100,
		});
		const onLoadMore = vi.fn();
		vi.stubGlobal("IntersectionObserver", FakeIntersectionObserver);
		const infinite = useInfiniteScroll(element, onLoadMore, {
			interval: 0,
			window: null,
		});

		element.dispatchEvent(new Event("scroll"));
		await flushAsync();

		expect(FakeIntersectionObserver.instances).toHaveLength(0);
		expect(onLoadMore).not.toHaveBeenCalled();
		expect(infinite.isLoading.value).toBe(false);

		infinite.stop();
	});

	it("stops listeners and visibility tracking", async () => {
		const element = createScrollElement({
			clientHeight: 100,
			scrollHeight: 200,
			scrollTop: 100,
		});
		const onLoadMore = vi.fn();
		const infinite = useInfiniteScroll(element, onLoadMore, {
			interval: 0,
			window: new FakeWindow(),
		});
		const observer = latestObserver();

		infinite.stop();
		observer.emit(element, true);
		element.dispatchEvent(new Event("scroll"));
		await flushAsync();

		expect(onLoadMore).not.toHaveBeenCalled();
		expect(observer.observed.size).toBe(0);
	});
});
