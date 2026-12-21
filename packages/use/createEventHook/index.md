---
category: Utilities
---

# createEventHook

Utility for creating event hooks.

## Usage

```ts
import { createEventHook } from "@sigrea/use";

export function useMyFetch(url: string) {
	const fetchResult = createEventHook<Response>();
	const fetchError = createEventHook<string>();

	fetch(url)
		.then((result) => fetchResult.trigger(result))
		.catch((error) => fetchError.trigger(String(error)));

	return {
		onResult: fetchResult.on,
		onError: fetchError.on,
	};
}
```

```ts
const { onResult, onError } = useMyFetch("/api/data");

onResult((result) => {
	console.log(result);
});

onError((error) => {
	console.error(error);
});
```

`on()` returns an `off()` handle for that registration. A function registered
more than once runs once per trigger. `off(fn)` removes every registration of
that function, and `clear()` removes all registrations.

```ts
const hook = createEventHook<number>();
const listener = (value: number) => {
	console.log(value);
};

const { off } = hook.on(listener);

await hook.trigger(1);

off();
await hook.trigger(2);
```

Disposing a Sigrea scope removes registrations made in that scope.

A listener that throws stops dispatch immediately. Any earlier listeners
that later reject still report their errors. Otherwise, `trigger()` returns
a promise for the results in registration order. It rejects as soon as any
listener rejects.
