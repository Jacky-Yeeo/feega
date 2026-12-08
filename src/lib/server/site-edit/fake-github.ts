import { createHash } from 'node:crypto';

type Commit = { sha: string; tree: string; files: Record<string, string>; parent?: string };

const NOT_FOUND = 404;
const OK = 200;
const CREATED = 201;
const UNPROCESSABLE = 422;

const sha = (text: string) => createHash('sha1').update(text).digest('hex');
const answer = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

export function fakeGithub(initial: Record<string, string>, { push = true }: { push?: boolean } = {}) {
  const commits = new Map<string, Commit>();
  const blobs = new Map<string, string>();
  const trees = new Map<string, Record<string, string>>();
  const refs = new Map<string, string>();
  const requests: string[] = [];
  let onCommit: (() => void) | null = null;

  function addCommit(files: Record<string, string>): Commit {
    const tree = sha(`tree:${JSON.stringify(files)}:${commits.size}`);
    const made = { sha: sha(`commit:${tree}`), tree, files };
    commits.set(made.sha, made);
    trees.set(tree, files);
    Object.values(files).forEach((text) => blobs.set(sha(text), text));

    return made;
  }

  const first = addCommit(initial);
  refs.set('main', first.sha);

  async function send(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    const url = new URL(String(input));
    const method = init?.method ?? 'GET';
    const path = url.pathname.replace(/^\/repos\/[^/]+\/[^/]+/, '');
    requests.push(`${method} ${path}`);
    const body = init?.body ? JSON.parse(String(init.body)) : {};

    if (method === 'GET' && path === '') {
      return answer(OK, { permissions: { pull: true, push } });
    }
    if (method === 'GET' && path.startsWith('/commits/')) {
      const head = refs.get(path.slice('/commits/'.length));

      return head ? answer(OK, { sha: head }) : answer(NOT_FOUND, {});
    }
    if (method === 'GET' && path.startsWith('/git/commits/')) {
      return answer(OK, { tree: { sha: commits.get(path.slice('/git/commits/'.length))!.tree } });
    }
    if (method === 'GET' && path.startsWith('/git/trees/')) {
      const files = trees.get(path.slice('/git/trees/'.length))!;

      return answer(OK, { tree: Object.entries(files).map(([file, text]) => ({ path: file, type: 'blob', sha: sha(text), size: text.length })) });
    }
    if (method === 'GET' && path.startsWith('/git/blobs/')) {
      return answer(OK, { content: Buffer.from(blobs.get(path.slice('/git/blobs/'.length))!).toString('base64') });
    }
    if (method === 'POST' && path === '/git/blobs') {
      blobs.set(sha(body.content), body.content);

      return answer(CREATED, { sha: sha(body.content) });
    }
    if (method === 'POST' && path === '/git/trees') {
      const merged = { ...[...trees.entries()].find(([id]) => id === body.base_tree)![1] };
      for (const entry of body.tree) {
        merged[entry.path] = blobs.get(entry.sha)!;
      }
      const tree = sha(`tree:${JSON.stringify(merged)}`);
      trees.set(tree, merged);

      return answer(CREATED, { sha: tree });
    }
    if (method === 'POST' && path === '/git/commits') {
      onCommit?.();
      onCommit = null;
      const made = { sha: sha(`commit:${body.tree}:${body.parents[0]}:${body.message}`), tree: body.tree, files: trees.get(body.tree)!, parent: body.parents[0] };
      commits.set(made.sha, { ...made });
      messages.set(made.sha, body.message);

      return answer(CREATED, { sha: made.sha });
    }
    if (method === 'PATCH' && path.startsWith('/git/refs/heads/')) {
      const branch = path.slice('/git/refs/heads/'.length);
      if (!push) {
        return answer(NOT_FOUND, {});
      }
      if (!body.force && commits.get(body.sha)?.parent !== refs.get(branch)) {
        return answer(UNPROCESSABLE, { message: 'Update is not a fast forward' });
      }
      refs.set(branch, body.sha);

      return answer(OK, {});
    }

    return answer(UNPROCESSABLE, { message: `unhandled ${method} ${path}` });
  }

  const messages = new Map<string, string>();

  return {
    send: send as typeof fetch,
    requests,
    head: () => refs.get('main')!,
    filesAt: (head: string) => commits.get(head)!.files,
    messageAt: (head: string) => messages.get(head),
    advance: (files: Record<string, string>) => refs.set('main', addCommit(files).sha),
    advanceWhileCommitting: (files: Record<string, string>) => void (onCommit = () => refs.set('main', addCommit(files).sha))
  };
}
