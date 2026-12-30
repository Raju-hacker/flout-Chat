import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { cn } from '@project/components/lib/utils';
import { ChatSidebar } from '../../components/ChatSidebar';
import { ChatPane, EmptyPane } from '../../components/ChatPane';
import { conversationsQuery, meQuery } from '../../lib/queries';

export const Route = createFileRoute('/_app/chat')({
  validateSearch: z.object({ c: z.string().optional() }),
  head: () => ({ meta: [{ title: 'Chats — Flout' }] }),
  loader: ({ context }) => Promise.all([context.queryClient.query(meQuery), context.queryClient.query(conversationsQuery)]),
  pendingComponent: () => <div className="grid h-screen place-items-center text-muted-foreground">Loading Flout…</div>,
  component: ChatPage,
});

function ChatPage() {
  const { c } = Route.useSearch();
  return (
    <div className="mx-auto flex h-[100dvh] max-w-7xl gap-4 overflow-x-hidden p-0 sm:p-4 md:pb-24 lg:pb-4">
      <aside className={cn('w-full shrink-0 pb-[calc(5rem+env(safe-area-inset-bottom,0px))] md:w-[360px] md:pb-0 lg:w-[380px]', c ? 'hidden md:flex' : 'flex')}>
        <ChatSidebar activeId={c} />
      </aside>
      <main className={cn('min-w-0 flex-1', c ? 'flex' : 'hidden md:flex')}>
        {c ? <ChatPane key={c} id={c} /> : <EmptyPane />}
      </main>
    </div>
  );
}
