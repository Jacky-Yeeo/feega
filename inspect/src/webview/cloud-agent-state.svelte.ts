import { ToView, type ViewMessage } from '../messages';
import { EMPTY_FEED, feedWith } from './cloud-agent';

export const cloudAgent = $state({ feed: EMPTY_FEED });

export function cloudAgentHeard(message: ViewMessage) {
  if (message.kind === ToView.AgentStep) {
    cloudAgent.feed = feedWith(cloudAgent.feed, message.entry);
  }
  if (message.kind === ToView.AgentPause) {
    cloudAgent.feed = { ...cloudAgent.feed, paused: message.paused };
  }
  if (message.kind === ToView.AgentPresence) {
    cloudAgent.feed = { ...cloudAgent.feed, present: message.agents };
  }
}
