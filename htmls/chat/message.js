import { getDatabase, ref, set, get, update, onValue } from "https://www.gstatic.com/firebasejs/11.9.1/firebase-database.js";
import { app, auth } from "../../js/auth.js";

const db = getDatabase(app, "https://neobranium-default-rtdb.firebaseio.com");

// Delete Message
document.addEventListener('click', async (e) => {
    const deleteBtn = e.target.closest('.delete-btn');
    if (deleteBtn) {
        const messageId = deleteBtn.dataset.messageId;
        try {
            await update(ref(db, `messages/${messageId}`), { deleted: true });
            console.log('Message deleted:', messageId);
            alert('Message deleted successfully.');
        } catch (error) {
            console.error('Error deleting message:', error);
            alert('Failed to delete message: ' + error.message);
        }
    }
});

// Message Reactions
document.addEventListener('click', (e) => {
    const message = e.target.closest('.message');
    const reactionBtn = e.target.closest('.reaction-btn');
    const reactionPicker = e.target.closest('.message')?.querySelector('.reaction-picker');

    // Close all open reaction pickers
    document.querySelectorAll('.reaction-picker.show').forEach(picker => {
        if (picker !== reactionPicker) picker.classList.remove('show');
    });

    if (message && !reactionBtn && !e.target.closest('.menu-btn') && !e.target.closest('.menu')) {
        // Toggle reaction picker on message click (except menu or reaction buttons)
        reactionPicker?.classList.toggle('show');
    } else if (reactionBtn) {
        // Handle reaction submission
        const messageId = reactionBtn.dataset.messageId;
        const emoji = reactionBtn.dataset.emoji;
        if (!messageId || !auth.currentUser) {
            alert('Error: Unable to add reaction. Please try again.');
            return;
        }

        // Check if user has already reacted
        const reactionRef = ref(db, `reactions/${messageId}/${auth.currentUser.uid}`);
        get(reactionRef).then(snapshot => {
            if (snapshot.exists()) {
                alert('You have already reacted to this message.');
                return;
            }

            // Store reaction
            set(reactionRef, {
                emoji: emoji,
                timestamp: Date.now()
            }).then(() => {
                console.log('Reaction added:', { messageId, userId: auth.currentUser.uid, emoji });
            }).catch(error => {
                console.error('Error adding reaction:', error);
                alert('Failed to add reaction: ' + error.message);
            });
        }).catch(error => {
            console.error('Error checking reaction:', error);
            alert('Failed to check reaction: ' + error.message);
        });
    } else {
        // Close reaction picker if clicking outside
        document.querySelectorAll('.reaction-picker.show').forEach(picker => picker.classList.remove('show'));
    }
});

// Keep one RTDB subscription per visible message and release subscriptions
// when chat.js replaces the message list after a realtime update.
const reactionListeners = new Map();

// Update reactions display
const updateReactions = (messageId, reactionsDiv) => {
    const current = reactionListeners.get(messageId);
    if (current?.element === reactionsDiv) return;
    current?.unsubscribe?.();

    const reactionsRef = ref(db, `reactions/${messageId}`);
    const entry = { element: reactionsDiv, unsubscribe: null };
    entry.unsubscribe = onValue(reactionsRef, (snapshot) => {
        const reactions = snapshot.val();
        if (reactions) {
            const reactionCounts = { '👍': 0, '👎': 0, '😄': 0 };
            Object.values(reactions).forEach(reaction => {
                if (reaction.emoji) reactionCounts[reaction.emoji]++;
            });
            reactionsDiv.innerHTML = Object.entries(reactionCounts)
                .filter(([_, count]) => count > 0)
                .map(([emoji, count]) => `${emoji} ${count}`)
                .join(' ');
        } else {
            reactionsDiv.innerHTML = '';
        }
    }, (error) => {
        console.error(`Error loading reactions for ${messageId}:`, error);
        reactionsDiv.textContent = 'Reactions unavailable.';
        if (reactionListeners.get(messageId) === entry) {
            reactionListeners.delete(messageId);
            delete reactionsDiv.dataset.initialized;
        }
    });
    reactionListeners.set(messageId, entry);
};

// Initialize reaction pickers and listeners
document.addEventListener('DOMContentLoaded', () => {
    const messageList = document.getElementById('message-list');
    // Watch for changes in message list to add reaction pickers
    const observer = new MutationObserver(() => {
        const visibleElements = new Map(Array.from(document.querySelectorAll('.message'))
            .map(message => [message.querySelector('.menu-btn')?.dataset.messageId, message.querySelector('.reactions')])
            .filter(([messageId, reactionsDiv]) => messageId && reactionsDiv));

        for (const [messageId, entry] of reactionListeners) {
            if (visibleElements.get(messageId) !== entry.element) {
                entry.unsubscribe?.();
                reactionListeners.delete(messageId);
            }
        }

        document.querySelectorAll('.message').forEach(message => {
            const messageId = message.querySelector('.menu-btn')?.dataset.messageId;
            let reactionsDiv = message.querySelector('.reactions');
            if (messageId && reactionsDiv && !reactionsDiv.dataset.initialized) {
                // Add reaction picker
                const picker = document.createElement('div');
                picker.className = 'reaction-picker hidden absolute left-0 bottom-[-40px] bg-gray-800 border border-indigo-500/30 rounded-lg shadow-lg z-10 flex gap-2 p-2';
                ['👍', '👎', '😄'].forEach((emoji) => {
                    const button = document.createElement('button');
                    button.className = 'reaction-btn text-xl';
                    button.dataset.messageId = messageId;
                    button.dataset.emoji = emoji;
                    button.textContent = emoji;
                    picker.appendChild(button);
                });
                message.appendChild(picker);
                // Update reactions display
                updateReactions(messageId, reactionsDiv);
                reactionsDiv.dataset.initialized = true;
            }
        });
    });
    observer.observe(messageList, { childList: true, subtree: true });
});

// Search Messages (client-side)
document.getElementById('search-input')?.addEventListener('input', () => {
    // Trigger re-render by updating messages (handled in index.html onValue)
    document.getElementById('message-list').dispatchEvent(new Event('input'));
});
