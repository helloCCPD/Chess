import { useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import type { ChatMessage, RoomRole } from '../shared/chessTypes';

interface ChatPanelProps {
  messages: ChatMessage[];
  role: RoomRole;
  onSend: (text: string) => void;
}

function formatMessageTime(ts: number): string {
  try {
    return new Date(ts).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function ChatPanel({ messages, role, onSend }: ChatPanelProps) {
  const [draft, setDraft] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages.length]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || role === 'spectator') return;
    onSend(cleaned);
    setDraft('');
  };

  return (
    <div className="flex flex-col flex-1 min-h-0" data-testid="chat-panel">
      <div
        ref={listRef}
        className="flex-1 overflow-y-auto px-3 py-3 min-h-[160px] max-h-[300px] lg:max-h-none flex flex-col gap-2.5"
      >
        {messages.length === 0 ? (
          <div className="h-full flex items-center justify-center text-xs text-[#8B8883] py-8 text-center">
            No messages yet. Say hello to your opponent.
          </div>
        ) : (
          messages.map((msg) => {
            const isMine = role !== 'spectator' && msg.senderRole === role;
            return (
              <div
                key={msg.id}
                className={`flex flex-col max-w-[88%] ${
                  isMine ? 'self-end items-end' : 'self-start items-start'
                }`}
              >
                <div className="flex items-center gap-1.5 text-[11px] text-[#9E9B97] mb-0.5 px-1">
                  <span className="font-semibold text-[#D6D3CD]">{msg.senderName}</span>
                  <span aria-hidden="true">·</span>
                  <span>{msg.senderRole === 'w' ? 'White' : 'Black'}</span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{formatMessageTime(msg.timestamp)}</span>
                </div>
                <div
                  className={`px-3 py-1.5 rounded-lg text-sm leading-snug break-words ${
                    isMine
                      ? 'bg-[#3D5229] text-white border border-[#81B64C]/35'
                      : 'bg-[#322F2B] text-[#F1F0ED] border border-white/10'
                  }`}
                >
                  {msg.text}
                </div>
              </div>
            );
          })
        )}
      </div>

      {role === 'spectator' ? (
        <div className="px-3 py-2.5 border-t border-white/10 bg-[#211F1C] text-center text-xs text-[#9E9B97]">
          Spectators can read chat between the two players
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="p-2.5 border-t border-white/10 bg-[#211F1C] flex items-center gap-2"
        >
          <label htmlFor="room-chat-input" className="sr-only">
            Chat message
          </label>
          <input
            id="room-chat-input"
            type="text"
            maxLength={280}
            placeholder="Message opponent…"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className="flex-1 min-w-0 px-3 py-2 rounded-[5px] bg-[#181614] border border-white/15 text-sm text-white placeholder-[#7A7772] focus:outline-none focus:border-[#81B64C]"
          />
          <button
            type="submit"
            aria-label="Send message"
            disabled={!draft.trim()}
            className="px-3 py-2 rounded-[5px] bg-[#81B64C] hover:bg-[#93C75D] disabled:opacity-40 disabled:pointer-events-none text-[#141A0E] font-bold text-xs inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" aria-hidden="true" />
            Send
          </button>
        </form>
      )}
    </div>
  );
}
