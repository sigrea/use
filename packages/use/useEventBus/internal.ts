import type { EventBusIdentifier, EventBusListener } from "../types";

export type Registrations<T = unknown> = Map<
	EventBusListener<T>,
	Set<() => void>
>;

export const events = new Map<EventBusIdentifier, Registrations>();
