import type { Dialog, Message, Peer, User } from '@mtcute/node'

/** Trim long text so a 100-message page stays readable in a tool result. */
function preview(text: string, max = 160): string {
    return text.length > max ? `${text.slice(0, max)}…` : text
}

export function peerInfo(peer: Peer) {
    return {
        chat_id: peer.id,
        name: peer.displayName,
        username: peer.username ?? null,
        kind: peer.type,
    }
}

export function userInfo(user: User) {
    return {
        chat_id: user.id,
        name: user.displayName,
        username: user.username ?? null,
        phone: user.phoneNumber ?? null,
        is_bot: user.isBot,
    }
}

export function dialogInfo(dialog: Dialog) {
    return {
        ...peerInfo(dialog.peer),
        unread: dialog.unreadCount,
        pinned: dialog.isPinned,
        last_message: dialog.lastMessage ? preview(dialog.lastMessage.text) : '',
        last_message_id: dialog.lastMessage?.id ?? null,
        date: dialog.lastMessage?.date.toISOString() ?? null,
    }
}

export function messageInfo(message: Message) {
    return {
        message_id: message.id,
        chat_id: message.chat.id,
        chat_name: message.chat.displayName,
        sender_id: message.sender.id,
        sender_name: message.sender.displayName,
        outgoing: message.isOutgoing,
        date: message.date.toISOString(),
        text: message.text,
        media: message.media?.type ?? null,
        reply_to_message_id: message.replyToMessage?.id ?? null,
    }
}
