import {
  ToHost,
  ToView,
  type HostMessage,
  type ViewMessage,
} from "../messages";
import { plain } from "./plain";

export type Link = {
  send: (message: HostMessage) => void;
  listen: (handle: (message: ViewMessage) => void) => void;
};

const TOLD_TO_EMBEDDER = new Set<string>([ToHost.Selected, ToHost.Ready]);
const ONLY_FOR_EMBEDDER = new Set<string>([
  ToHost.ClientPreview,
  ToHost.ClientPreviewRevoke,
  ToHost.CloudAction,
  ToHost.SignOut,
]);
const NEVER_FROM_HOST = new Set<string>([ToView.Account]);
const TAKEN_FROM_EMBEDDER = new Set<string>([
  ToView.Peers,
  ToView.ClientPreview,
  ToView.CloudState,
  ToView.Account,
  ToView.AgentAsk,
]);

export function embedderOf(own: Window): Window | null {
  if (own.parent === own) {
    return null;
  }

  try {
    return own.parent.location.origin === own.location.origin
      ? own.parent
      : null;
  } catch {
    return null;
  }
}

export function embeddedLink(link: Link, own: Window, embedder: Window): Link {
  const askedByEmbedder = new Set<number>();

  const forEmbedder = (message: HostMessage): boolean => {
    if (message.kind !== ToHost.AgentAnswer) {
      return ONLY_FOR_EMBEDDER.has(message.kind);
    }

    return askedByEmbedder.delete(message.id);
  };

  return {
    send: (message) => {
      if (forEmbedder(message)) {
        embedder.postMessage(plain(message), own.location.origin);
        return;
      }

      link.send(message);
      if (TOLD_TO_EMBEDDER.has(message.kind)) {
        embedder.postMessage(plain(message), own.location.origin);
      }
    },
    listen: (handle) => {
      link.listen((message) =>
        NEVER_FROM_HOST.has(message.kind) ? undefined : handle(message),
      );
      own.addEventListener("message", (event) => {
        if (
          event.source !== embedder ||
          !TAKEN_FROM_EMBEDDER.has(event.data?.kind)
        ) {
          return;
        }

        if (event.data.kind === ToView.AgentAsk) {
          askedByEmbedder.add(event.data.id);
        }

        handle(event.data as ViewMessage);
      });
    },
  };
}
