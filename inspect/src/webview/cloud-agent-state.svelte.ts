import { ToView, type ViewMessage } from '../messages';
import { NOT_CONNECTED, paused, undone, type CloudAgent } from './cloud-agent';

export const cloudAgent = $state<{ agent: CloudAgent | null }>({ agent: null });

export function cloudAgentHeard(message: ViewMessage) {
  if (message.kind === ToView.CloudAgent) {
    cloudAgent.agent = message.agent;
  }
}

export const agentUndo = (id: string) => cloudAgent.agent && (cloudAgent.agent = undone(cloudAgent.agent, id, false));

export const agentPause = (on: boolean) => cloudAgent.agent && (cloudAgent.agent = paused(cloudAgent.agent, on));

export const agentDisconnect = () => (cloudAgent.agent = NOT_CONNECTED);
