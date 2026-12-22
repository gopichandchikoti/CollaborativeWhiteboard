import './ui-setup';
import { UISocket } from './ui-setup';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { App } from '../src/App';
import { BoardEditor } from '../src/components/BoardEditor';
import { BoardItem } from '../src/types/board';
import { board, fixtureApi, user } from './ui-fixtures';

function pointer(canvas: HTMLCanvasElement, type: string, x: number, y: number) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 });
  Object.defineProperties(event, { pointerId: { value: 1 }, isPrimary: { value: true } });
  fireEvent(canvas, event);
}
const click = (canvas: HTMLCanvasElement, x: number, y: number) => {
  pointer(canvas, 'pointerdown', x, y);
  pointer(canvas, 'pointerup', x, y);
};
const updates = () => UISocket.instances[0].sent.filter((message) => message.type === 'update');

/** Opens a board and places one sticky note at 200,200 with the default 120 x 100 size. */
async function boardWithNote() {
  fixtureApi();
  const { container } = render(<BoardEditor boardId={board.id} user={user} onBack={vi.fn()} />);
  await screen.findByText('All changes saved');
  const canvas = container.querySelector('canvas')!;
  fireEvent.click(screen.getByRole('button', { name: 'Sticky Note' }));
  click(canvas, 200, 200);
  await screen.findByLabelText('Object text');
  await screen.findByText('All changes saved');
  return canvas;
}
let doc = new Y.Doc();
beforeEach(() => {
  doc = new Y.Doc();
});
/** Applies a change the way another person's browser would send it. */
function collaborator(change: (item: BoardItem) => BoardItem) {
  updates().forEach((message) => Y.applyUpdate(doc, Buffer.from(String(message.data), 'base64')));
  const items = doc.getMap<BoardItem>('items');
  const before = Y.encodeStateVector(doc);
  const [item] = items.values();
  items.set(item.id, change(item));
  const data = Buffer.from(Y.encodeStateAsUpdate(doc, before)).toString('base64');
  act(() => UISocket.instances[0].receive({ type: 'update', data }));
}
const field = (name: string) => screen.getByLabelText<HTMLInputElement>(name);

it('keeps text being typed when a collaborator moves the same object, and saves both changes', async () => {
  await boardWithNote();
  fireEvent.change(field('Object text'), { target: { value: 'A long thought' } });
  collaborator((item) => ({ ...item, x: 260 }));
  expect(field('Object text').value).toBe('A long thought');
  expect(field('X position').value).toBe('260');
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  collaborator((item) => {
    expect(item).toMatchObject({ x: 260, text: 'A long thought' });
    return { ...item, x: 300, text: 'Reworded by someone else' };
  });
  expect(field('X position').value).toBe('300');
  expect(field('Object text').value).toBe('Reworded by someone else');
});
it('selects an object without recording a change, so undo still reverses the last real edit', async () => {
  const canvas = await boardWithNote();
  const before = updates().length;
  fireEvent.keyDown(window, { key: 'Escape' });
  click(canvas, 240, 240);
  expect(field('X position').value).toBe('200');
  expect(updates()).toHaveLength(before);
  fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
  expect(screen.queryByLabelText('Object text')).toBeNull();
});
it('focuses the text box when an object is double-clicked', async () => {
  const canvas = await boardWithNote();
  fireEvent.keyDown(window, { key: 'Escape' });
  click(canvas, 240, 240);
  click(canvas, 240, 240);
  fireEvent.doubleClick(canvas, { clientX: 240, clientY: 240 });
  expect(document.activeElement).toBe(field('Object text'));
});
it('returns to the sign-in screen when the session has expired', async () => {
  const { fetcher } = fixtureApi();
  render(<App />);
  const open = await screen.findByRole('button', { name: `Open ${board.title}` });
  fireEvent.click(open);
  await screen.findByText('All changes saved');
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) =>
    String(input).startsWith('/api/auth/')
      ? fetcher(input, init)
      : new Response(JSON.stringify({ code: 'signInRequired' }), { status: 401 }),
  );
  fireEvent.click(screen.getByRole('button', { name: 'Back to boards' }));
  await screen.findByRole('heading', { name: 'Sign in' });
  await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Please sign in again.'));
  vi.stubGlobal('fetch', fetcher);
  fireEvent.change(screen.getByLabelText('Email address'), { target: { value: user.email } });
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'synthetic-password' } });
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
  await screen.findByRole('heading', { name: 'Your boards' });
  expect(screen.queryByRole('alert')).toBeNull();
});
