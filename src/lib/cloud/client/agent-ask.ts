import { questionOf, type AskArgs, type AskKind, isAskKind, type Answered } from '../../../../packages/share-protocol/src/ask';
import { AgentAsk, ToHost, ToView, type HostMessage, type ViewMessage } from '../../../../inspect/src/messages';

export type RoomQuestion = { kind: 'ask'; id: string; ask: AskKind; args?: AskArgs };

export type RoomAnswer = { kind: 'answer'; id: string } & Answered;

export type PageAskerDeps = { toEditor: (message: ViewMessage) => void; toRoom: (message: RoomAnswer) => void };

const EDITOR_ASKS: Partial<Record<AskKind, AgentAsk>> = {
  selection: AgentAsk.Context,
  changes: AgentAsk.Changes,
  screenshot: AgentAsk.Screenshot,
  read_file: AgentAsk.Read,
  write_file: AgentAsk.Write
};

const NOT_IN_BROWSER = 'The browser editor does not take this question. Open the project in Feega Cloud so the sandbox host answers.';

const INVALID_QUESTION = 'The question needs a path inside the project, and the whole new file to write.';

type Answer = Extract<HostMessage, { kind: ToHost.AgentAnswer }>;

export function pageAsker({ toEditor, toRoom }: PageAskerDeps) {
  const open = new Map<number, string>();
  let next = 0;

  return {
    asked: ({ id, ask, args }: RoomQuestion) => {
      if (!isAskKind(ask)) {
        return;
      }
      const question = questionOf(ask, args);
      if (!question.ok) {
        toRoom({ kind: 'answer', id, text: null, png: null, error: INVALID_QUESTION });
        return;
      }
      const editorAsk = EDITOR_ASKS[ask];
      if (!editorAsk) {
        toRoom({ kind: 'answer', id, text: null, png: null, error: NOT_IN_BROWSER });
        return;
      }
      const local = ++next;
      open.set(local, id);
      toEditor({ kind: ToView.AgentAsk, id: local, ask: editorAsk, selection: false, ...(question.args && { file: question.args }) });
    },
    answered: ({ id, text, png, error }: Answer) => {
      const remote = open.get(id);
      if (remote === undefined) {
        return;
      }
      open.delete(id);
      toRoom({ kind: 'answer', id: remote, text, png, ...(error && { error }) });
    }
  };
}
