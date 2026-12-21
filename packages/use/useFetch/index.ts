import {
	computed,
	getCurrentScope,
	onMount,
	readonly,
	signal,
	watch,
} from "@sigrea/core";

import { defaultWindow, resolveTarget, resolveValue } from "../../shared";
import { createEventHook } from "../createEventHook";
import { tryOnScopeDispose } from "../tryOnScopeDispose";
import type {
	BeforeFetchContext,
	MaybeTarget,
	MaybeValue,
	UseFetchDataType,
	UseFetchFetch,
	UseFetchMethod,
	UseFetchOptions,
	UseFetchReturn,
	UseFetchReturnBase,
	UseFetchUrl,
	UseFetchWindowLike,
} from "../types";

interface FetchConfig {
	method: UseFetchMethod;
	payload?: MaybeValue<unknown>;
	payloadType?: string;
	type: UseFetchDataType;
}

interface RequestState {
	phase: "idle" | "fetching" | "finished";
	aborted: boolean;
	statusCode: number | null;
	response: Response | null;
	error: unknown;
	data: unknown;
}

interface Execution {
	automatic: boolean;
	errors: unknown[];
	controller?: AbortController;
	detachAbort?: () => void;
	timer?: ReturnType<typeof setTimeout>;
}

type FetchOutcome = { response: Response } | { error: unknown };

const payloadTypeMapping: Record<string, string> = {
	json: "application/json",
	text: "text/plain",
};

function reportCallbackError(error: unknown): void {
	console.error("useFetch callback failed", error);
}

const useFetchOptionKeys = new Set([
	"afterFetch",
	"beforeFetch",
	"fetch",
	"immediate",
	"initialData",
	"onFetchError",
	"refetch",
	"timeout",
	"updateDataOnError",
	"window",
]);

function isUseFetchOptions(value: unknown): value is UseFetchOptions {
	if (value === null || typeof value !== "object") {
		return false;
	}

	return Object.keys(value).some((key) => useFetchOptionKeys.has(key));
}

function headersToObject(
	headers: HeadersInit | undefined,
): Record<string, string> {
	const result: Record<string, string> = {};

	if (headers === undefined) {
		return result;
	}

	if (typeof Headers !== "undefined" && headers instanceof Headers) {
		headers.forEach((value, key) => {
			result[key] = value;
		});
		return result;
	}

	if (Array.isArray(headers)) {
		for (const [key, value] of headers) {
			result[key] = value;
		}
		return result;
	}

	return {
		...(headers as Record<string, string>),
	};
}

function mergeHeaders(
	base: HeadersInit | undefined,
	overrides: HeadersInit | undefined,
): Record<string, string> {
	return {
		...headersToObject(base),
		...headersToObject(overrides),
	};
}

function mergeRequestOptions(
	base: RequestInit,
	overrides: RequestInit | undefined,
): RequestInit {
	return {
		...base,
		...overrides,
		headers: mergeHeaders(base.headers, overrides?.headers),
	};
}

function hasHeader(headers: Record<string, string>, name: string): boolean {
	const target = name.toLowerCase();
	return Object.keys(headers).some((key) => key.toLowerCase() === target);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
	if (value === null || typeof value !== "object") {
		return false;
	}

	const prototype = Object.getPrototypeOf(value);
	return prototype === Object.prototype || prototype === null;
}

function createResponseError(response: Response): Error {
	return new Error(response.statusText || `HTTP ${response.status}`);
}

function createTimeoutReason(timeout: number): unknown {
	if (typeof DOMException === "function") {
		return new DOMException(
			`Fetch request timed out after ${timeout}ms.`,
			"AbortError",
		);
	}

	return new Error(`Fetch request timed out after ${timeout}ms.`);
}

function readResponse(
	response: Response,
	type: UseFetchDataType,
): Promise<unknown> {
	switch (type) {
		case "arrayBuffer":
			return response.clone().arrayBuffer();
		case "blob":
			return response.clone().blob();
		case "formData":
			return response.clone().formData();
		case "json":
			return response.clone().json();
		case "text":
			return response.clone().text();
	}
}

function prepareRequestOptions(
	fetchOptions: RequestInit,
	config: FetchConfig,
): RequestInit {
	const defaultOptions: RequestInit = {
		method: config.method,
		headers: {},
	};
	const options: RequestInit = {
		...defaultOptions,
		...fetchOptions,
		headers: mergeHeaders(defaultOptions.headers, fetchOptions.headers),
	};
	const payload = resolveValue(config.payload);

	if (payload === null || payload === undefined) {
		return options;
	}

	const headers = headersToObject(options.headers);
	let payloadType = config.payloadType;

	if (
		payloadType === undefined &&
		(Array.isArray(payload) || isPlainObject(payload))
	) {
		payloadType = "json";
	}

	if (payloadType !== undefined && !hasHeader(headers, "Content-Type")) {
		headers["Content-Type"] = payloadTypeMapping[payloadType] ?? payloadType;
	}

	return {
		...options,
		body:
			payloadType === "json" ? JSON.stringify(payload) : (payload as BodyInit),
		headers,
	};
}

function bindAbortSignal(
	source: AbortSignal | null | undefined,
	controller: AbortController,
): () => void {
	if (source === null || source === undefined) {
		return () => {};
	}

	if (source.aborted) {
		controller.abort(source.reason);
		return () => {};
	}

	const abort = () => {
		controller.abort(source.reason);
	};
	source.addEventListener("abort", abort, { once: true });

	return () => {
		source.removeEventListener("abort", abort);
	};
}

/**
 * Reactive fetch request controls.
 */
export function useFetch<Data = unknown>(
	url: MaybeValue<UseFetchUrl>,
): UseFetchReturn<Data>;
export function useFetch<
	Data = unknown,
	TWindow extends UseFetchWindowLike = UseFetchWindowLike,
>(
	url: MaybeValue<UseFetchUrl>,
	options: UseFetchOptions<Data, TWindow>,
): UseFetchReturn<Data>;
export function useFetch<
	Data = unknown,
	TWindow extends UseFetchWindowLike = UseFetchWindowLike,
>(
	url: MaybeValue<UseFetchUrl>,
	fetchOptions: RequestInit,
	options?: UseFetchOptions<Data, TWindow>,
): UseFetchReturn<Data>;
export function useFetch<
	Data = unknown,
	TWindow extends UseFetchWindowLike = UseFetchWindowLike,
>(
	url: MaybeValue<UseFetchUrl>,
	...args:
		| []
		| [UseFetchOptions<Data, TWindow>]
		| [RequestInit, UseFetchOptions<Data, TWindow>?]
): UseFetchReturn<Data> {
	let fetchOptions: RequestInit = {};
	let options: UseFetchOptions<Data, TWindow> = {};

	if (args[0] !== undefined) {
		if (isUseFetchOptions(args[0])) {
			options = args[0] as UseFetchOptions<Data, TWindow>;
		} else {
			fetchOptions = args[0] as RequestInit;
		}
	}
	if (args[1] !== undefined) {
		options = args[1];
	}

	const {
		fetch: configuredFetch,
		immediate = true,
		initialData,
		refetch = false,
		timeout = 0,
		updateDataOnError = false,
	} = options;
	const windowTarget =
		"window" in options && options.window !== undefined
			? options.window
			: (defaultWindow as MaybeTarget<TWindow> | undefined);
	const currentWindow = () =>
		windowTarget === undefined
			? undefined
			: resolveTarget<TWindow>(windowTarget);
	const currentFetch = (): UseFetchFetch | undefined => {
		if (configuredFetch !== undefined) {
			return configuredFetch;
		}

		const window = currentWindow();
		if (typeof window?.fetch === "function") {
			return window.fetch.bind(window);
		}

		return undefined;
	};
	const config: FetchConfig = {
		method: "GET",
		type: "text",
	};
	const resolveInitialData = () => resolveValue(initialData) ?? null;

	const state = signal<RequestState>({
		phase: "idle",
		aborted: false,
		statusCode: null,
		response: null,
		error: null,
		data: resolveInitialData(),
	});
	const isFinished = computed(() => state.value.phase === "finished");
	const isFetching = computed(() => state.value.phase === "fetching");
	const canAbort = computed(
		() => typeof AbortController === "function" && isFetching.value,
	);
	const responseEvent = createEventHook<Response>();
	const errorEvent = createEventHook<unknown>();
	const finallyEvent = createEventHook<void>();
	const baseShell = {} as UseFetchReturnBase<unknown>;
	const shell = Object.create(baseShell) as UseFetchReturn<unknown>;

	let active: Execution | undefined;
	let queued: { immediate: boolean } | undefined;
	let shouldRefetch = false;
	let stopped = false;
	const waiters = new Set<(result: UseFetchReturnBase<unknown>) => void>();
	const finish = (aborted = state.peek().aborted) => {
		for (const resolve of waiters) {
			resolve(baseShell);
		}
		waiters.clear();
		state.value = { ...state.peek(), phase: "finished", aborted };
	};

	const clearTimer = (run: Execution) => {
		clearTimeout(run.timer);
		run.timer = undefined;
	};
	const release = (run: Execution) => {
		clearTimer(run);
		run.detachAbort?.();
		run.detachAbort = undefined;
	};
	const cancel = () => {
		const run = active;
		if (run === undefined) {
			return;
		}
		active = undefined;
		release(run);
		run.controller?.abort();
		if (active === undefined) {
			finish(run.controller?.signal.aborted);
		}
	};
	const abort = (reason?: unknown) => active?.controller?.abort(reason);

	const dispatch = async (
		run: Execution,
		throwOnFailed: boolean,
	): Promise<Response | null> => {
		if (stopped) {
			return null;
		}

		const previous = active;
		const request = { ...config };
		active = run;
		const isCurrent = () => active === run;
		let context: BeforeFetchContext | undefined;
		let fetchResponse: Response | null = null;
		let responseData: unknown = null;
		let outcome: FetchOutcome | undefined;
		let canceled = false;
		try {
			if (previous !== undefined) {
				release(previous);
				previous.controller?.abort();
			}
			if (!isCurrent()) {
				return null;
			}
			state.value = {
				...state.peek(),
				phase: "fetching",
				aborted: false,
				error: null,
				response: null,
				statusCode: null,
			};
			if (!isCurrent()) {
				return null;
			}

			const requestOptions = prepareRequestOptions(fetchOptions, request);
			const requestUrl = resolveValue(url);
			if (!isCurrent()) {
				return null;
			}
			if (typeof AbortController === "function") {
				const controller = new AbortController();
				run.controller = controller;
				const markAborted = () => {
					if (isCurrent()) {
						state.value = { ...state.peek(), aborted: true };
					}
				};
				controller.signal.addEventListener("abort", markAborted, {
					once: true,
				});
				const detach = bindAbortSignal(requestOptions.signal, controller);
				run.detachAbort = () => {
					detach();
					controller.signal.removeEventListener("abort", markAborted);
				};
			}
			context = {
				url: requestUrl,
				options: {
					...requestOptions,
					signal: run.controller?.signal ?? requestOptions.signal,
				},
				cancel() {
					canceled = true;
				},
			};
			if (!isCurrent()) {
				return null;
			}
			if (options.beforeFetch !== undefined) {
				const nextContext = await options.beforeFetch(context);
				if (nextContext?.url !== undefined) {
					context.url = nextContext.url;
				}
				if (nextContext?.options !== undefined) {
					context.options = mergeRequestOptions(
						context.options,
						nextContext.options,
					);
				}
			}

			if (!isCurrent()) {
				return null;
			}
			if (
				run.controller !== undefined &&
				context.options.signal !== run.controller.signal
			) {
				const detachOriginal = run.detachAbort;
				const detachOverride = bindAbortSignal(
					context.options.signal,
					run.controller,
				);
				run.detachAbort = () => {
					detachOriginal?.();
					detachOverride();
				};
				context.options.signal = run.controller.signal;
			}
			const fetch = currentFetch();
			if (canceled || fetch === undefined || !isCurrent()) {
				return null;
			}

			const timeoutValue = resolveValue(timeout);
			if (!isCurrent()) {
				return null;
			}
			if (timeoutValue > 0 && run.controller !== undefined) {
				const controller = run.controller;
				run.timer = setTimeout(() => {
					controller.abort(createTimeoutReason(timeoutValue));
				}, timeoutValue);
			}

			fetchResponse = await fetch(context.url, context.options);
			if (!isCurrent()) {
				return fetchResponse;
			}
			state.value = {
				...state.peek(),
				response: fetchResponse,
				statusCode: fetchResponse.status,
			};
			if (!isCurrent()) {
				return fetchResponse;
			}
			responseData = await readResponse(fetchResponse, request.type);
			clearTimer(run);
			if (!isCurrent()) {
				return fetchResponse;
			}

			if (!fetchResponse.ok) {
				throw createResponseError(fetchResponse);
			}

			if (options.afterFetch !== undefined) {
				const nextContext = await options.afterFetch({
					context,
					data: responseData as Data | null,
					execute,
					response: fetchResponse,
				});
				if (!isCurrent()) {
					return fetchResponse;
				}
				if (nextContext?.data !== undefined) {
					responseData = nextContext.data;
				}
			}

			state.value = { ...state.peek(), data: responseData };
			outcome = { response: fetchResponse };
			return fetchResponse;
		} catch (caughtError) {
			clearTimer(run);
			let nextError: unknown = caughtError;
			if (
				context !== undefined &&
				isCurrent() &&
				options.onFetchError !== undefined
			) {
				try {
					const nextContext = await options.onFetchError({
						context,
						data: responseData as Data | null,
						error: caughtError,
						execute,
						response: fetchResponse,
					});
					if (nextContext?.error !== undefined) {
						nextError = nextContext.error;
					}
					if (nextContext?.data !== undefined) {
						responseData = nextContext.data;
					}
				} catch (error) {
					run.errors.push(error);
				}
			}
			if (isCurrent()) {
				const nextData = updateDataOnError
					? responseData
					: resolveInitialData();
				if (isCurrent()) {
					state.value = { ...state.peek(), error: nextError, data: nextData };
					outcome = { error: nextError };
				}
			}
			if (throwOnFailed) {
				run.errors.unshift(nextError);
			}
			return null;
		} finally {
			release(run);
			if (outcome !== undefined && isCurrent()) {
				try {
					if ("response" in outcome) {
						await responseEvent.trigger(outcome.response);
					} else {
						await errorEvent.trigger(outcome.error);
					}
				} catch (error) {
					run.errors.push(error);
				}
			}
			if (isCurrent()) {
				active = undefined;
				finish();
				try {
					await finallyEvent.trigger();
				} catch (error) {
					run.errors.push(error);
				}
			}
		}
	};
	const runRequest = async (automatic: boolean, throwOnFailed = false) => {
		const run: Execution = { automatic, errors: [] };
		const response = await dispatch(run, throwOnFailed);
		const { errors } = run;
		if (errors.length > 0) {
			const error =
				errors.length === 1
					? errors[0]
					: new AggregateError(errors, "Fetch callbacks failed");
			if (throwOnFailed) {
				throw error;
			}
			reportCallbackError(error);
		}
		return response;
	};
	const execute = (throwOnFailed = false) => {
		queued = undefined;
		return runRequest(false, throwOnFailed);
	};
	const queueAutomatic = (immediate: boolean) => {
		if (stopped || queued !== undefined || (!immediate && !shouldRefetch)) {
			return;
		}
		const job = { immediate };
		queued = job;
		queueMicrotask(() => {
			if (queued !== job) {
				return;
			}
			queued = undefined;
			if (job.immediate || shouldRefetch) {
				void runRequest(true).catch(reportCallbackError);
			}
		});
	};

	let stopInputs: (() => void) | undefined;
	let stopPayload: (() => void) | undefined;
	let mountedScope: ReturnType<typeof getCurrentScope>;
	const refreshPayloadWatch = () => {
		stopPayload?.();
		if (stopInputs === undefined) {
			return;
		}
		const start = () =>
			watch(
				() => resolveValue(config.payload),
				() => queueAutomatic(false),
				{ deep: true, flush: "sync" },
			);
		stopPayload =
			mountedScope === undefined ? start() : mountedScope.run(start);
	};
	const stopMonitoring = () => {
		queued = undefined;
		stopInputs?.();
		stopPayload?.();
		stopInputs = undefined;
		stopPayload = undefined;
		mountedScope = undefined;
	};
	const startMonitoring = () => {
		if (stopped) {
			return;
		}
		mountedScope = getCurrentScope();
		shouldRefetch = resolveValue(refetch);
		stopInputs = watch(
			[() => resolveValue(refetch), () => resolveValue(url)],
			([enabled]) => {
				shouldRefetch = enabled;
				queueAutomatic(false);
			},
			{ flush: "sync" },
		);
		refreshPayloadWatch();
		if (immediate && active === undefined) {
			queueAutomatic(true);
		}
		return () => {
			const hadQueuedRequest = queued !== undefined;
			stopMonitoring();
			if (active?.automatic) {
				cancel();
			} else if (hadQueuedRequest && active === undefined) {
				finish();
			}
		};
	};
	const waitUntilFinished = (): Promise<UseFetchReturnBase<unknown>> => {
		if (state.peek().phase === "finished") {
			return Promise.resolve(baseShell);
		}
		return new Promise((resolve) => {
			waiters.add(resolve);
		});
	};
	const setMethod =
		(method: UseFetchMethod) =>
		(
			payload?: MaybeValue<unknown>,
			payloadType?: string,
		): UseFetchReturn<unknown> => {
			if (!isFetching.value) {
				config.method = method;
				config.payload = payload;
				config.payloadType = payloadType;
				refreshPayloadWatch();
			}

			return shell;
		};
	function setType<NextData>(
		type: UseFetchDataType,
	): () => UseFetchReturn<NextData> {
		return () => {
			if (!isFetching.value) {
				config.type = type;
			}

			return shell as UseFetchReturn<NextData>;
		};
	}
	function setJsonType(): <Json = unknown>() => UseFetchReturn<Json> {
		return <Json = unknown>() => {
			if (!isFetching.value) {
				config.type = "json";
			}

			return shell as UseFetchReturn<Json>;
		};
	}
	const stop = () => {
		if (stopped) {
			return;
		}

		stopped = true;
		stopMonitoring();
		if (active === undefined) {
			finish();
		} else {
			cancel();
		}
	};
	Object.assign(baseShell, {
		isFinished: readonly(isFinished),
		isFetching: readonly(isFetching),
		canAbort: readonly(canAbort),
		aborted: readonly(computed(() => state.value.aborted)),
		statusCode: readonly(computed(() => state.value.statusCode)),
		response: readonly(computed(() => state.value.response)),
		error: readonly(computed(() => state.value.error)),
		data: readonly(computed(() => state.value.data)),
		execute,
		abort,
		stop,
		onFetchResponse: responseEvent.on,
		onFetchError: errorEvent.on,
		onFetchFinally: finallyEvent.on,
		get: setMethod("GET"),
		post: setMethod("POST"),
		put: setMethod("PUT"),
		delete: setMethod("DELETE"),
		patch: setMethod("PATCH"),
		head: setMethod("HEAD"),
		options: setMethod("OPTIONS"),
		json: setJsonType(),
		text: setType<string>("text"),
		blob: setType<Blob>("blob"),
		arrayBuffer: setType<ArrayBuffer>("arrayBuffer"),
		formData: setType<FormData>("formData"),
	});
	Object.assign(shell, {
		// biome-ignore lint/suspicious/noThenProperty: VueUse-compatible await support.
		then<TResult1 = UseFetchReturnBase<unknown>, TResult2 = never>(
			onFulfilled?:
				| ((
						value: UseFetchReturnBase<unknown>,
				  ) => TResult1 | PromiseLike<TResult1>)
				| null,
			onRejected?:
				| ((reason: unknown) => TResult2 | PromiseLike<TResult2>)
				| null,
		): PromiseLike<TResult1 | TResult2> {
			return waitUntilFinished().then(onFulfilled, onRejected);
		},
	});

	tryOnScopeDispose(stop);

	try {
		onMount(startMonitoring);
	} catch {
		// Outside molecule setup, automatic requests use the current scope.
		startMonitoring();
	}

	return shell as UseFetchReturn<Data>;
}
