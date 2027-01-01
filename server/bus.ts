import { EventEmitter } from "node:events";
import type { Topic } from "../shared/types.ts";

const bus = new EventEmitter().setMaxListeners(0);

/** Tells every open browser that something changed. */
export const publish = (...topics: Topic[]) => topics.forEach((t) => bus.emit("topic", t));
export function subscribe(fn: (t: Topic) => void) {
  bus.on("topic", fn);
  return () => void bus.off("topic", fn);
}
