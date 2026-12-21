---
category: Sensors
---

# useInfiniteScroll

Runs a loader when a scroll target reaches an edge.

## Usage

```ts
import { useInfiniteScroll } from "@sigrea/use";

const list = document.querySelector("#list");
const items = [1, 2, 3, 4, 5];

const infinite = useInfiniteScroll(
	list,
	async () => {
		const nextItems = await fetchNextItems();
		items.push(...nextItems);
	},
	{
		distance: 16,
		canLoadMore: () => hasNextPage(),
	},
);
```

`reset()` schedules another check after content changes.

```ts
items.length = 0;
infinite.reset();
```

## Direction

The default direction is `bottom`. Other directions are supported when the
scroll container layout matches the scroll direction.

| Direction | Required CSS |
| --- | --- |
| `bottom` | No special settings |
| `top` | `display: flex; flex-direction: column-reverse;` |
| `left` | `display: flex; flex-direction: row-reverse;` |
| `right` | `display: flex;` |

Return `false` from `canLoadMore` when there is no more content. After a
successful load, the loader keeps filling the container while it has space.

If the loader throws or rejects, `error` holds the failure. The next scroll,
a change in visibility or `canLoadMore`, or a call to `reset()` can retry the
load. Retries respect the same minimum `interval`.

## SSR

```ts
const infinite = useInfiniteScroll(null, async () => {}, {
	window: null,
});
```

Passing `window: null` disables browser global fallback for visibility tracking.
