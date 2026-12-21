import { readonly, signal } from "@sigrea/core";
import type { Signal } from "@sigrea/core";

import { createEventNotifier } from "../createEventHook";
import type { UseConfirmDialogResult, UseConfirmDialogReturn } from "../types";

export function useConfirmDialog<
	OpenData = unknown,
	ConfirmData = unknown,
	CancelData = unknown,
>(
	isOpen: Signal<boolean> = signal(false),
): UseConfirmDialogReturn<OpenData, ConfirmData, CancelData> {
	const openHook = createEventNotifier<[OpenData | undefined]>();
	const confirmHook = createEventNotifier<[ConfirmData | undefined]>();
	const cancelHook = createEventNotifier<[CancelData | undefined]>();
	type Result = UseConfirmDialogResult<ConfirmData, CancelData>;
	let resolvePending: ((result: Result) => void) | undefined;

	const open = (data?: OpenData) => {
		resolvePending?.({ isCanceled: true });
		const promise = new Promise<Result>((resolve) => {
			resolvePending = resolve;
		});
		openHook.notify(data);
		if (resolvePending !== undefined) {
			isOpen.value = true;
		}

		return promise;
	};

	const close = (result: Result) => {
		// A synchronous watcher can open the next dialog as soon as isOpen changes.
		resolvePending?.(result);
		resolvePending = undefined;
		isOpen.value = false;
	};

	const confirm = (data?: ConfirmData) => {
		close({ data, isCanceled: false });
		confirmHook.notify(data);
	};

	const cancel = (data?: CancelData) => {
		close({ data, isCanceled: true });
		cancelHook.notify(data);
	};

	return {
		isOpen: readonly(isOpen),
		open,
		confirm,
		cancel,
		onOpen: openHook.on,
		onConfirm: confirmHook.on,
		onCancel: cancelHook.on,
	};
}
