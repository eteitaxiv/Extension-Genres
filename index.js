// Genres — a SillyTavern third-party extension.
// Provides two chat-scoped macros:
//   {{chat_genres}}  -> the genres string for the current chat (or '' if none).
//   {{genre}}        -> the assembled genre_switch block with the genres interpolated,
//                       or '' when genres are disabled/empty (so a preset injects nothing).
//
// A tag button in the message actions bar opens a popup to enable/disable and enter
// the genres for the current chat. State is stored per-chat in chat_metadata.

const MODULE_NAME = 'genres';

// DOM class/id of the injected button.
const BUTTON_CLASS = 'mes_genre';
const BUTTON_SELECTOR = '.' + BUTTON_CLASS;
const BUTTON_HTML =
    `<div title="Genres" class="mes_button ${BUTTON_CLASS} fa-solid fa-tags"
          data-i18n="[title]Genres" tabindex="0"></div>`;

// Guard against double macro registration.
let macrosRegistered = false;

/**
 * Get the live context. Never cache chatMetadata — the reference changes on chat switch.
 */
function ctx() {
    return SillyTavern.getContext();
}

/**
 * Read (and lazily initialize) this extension's per-chat store.
 * Returns a fresh reference each call via the live chatMetadata.
 */
function getStore() {
    const meta = ctx().chatMetadata;
    if (!meta || typeof meta !== 'object') {
        return { enabled: false, genres: '' };
    }
    if (!meta[MODULE_NAME] || typeof meta[MODULE_NAME] !== 'object') {
        meta[MODULE_NAME] = { enabled: false, genres: '' };
    }
    if (typeof meta[MODULE_NAME].enabled !== 'boolean') {
        meta[MODULE_NAME].enabled = false;
    }
    if (typeof meta[MODULE_NAME].genres !== 'string') {
        meta[MODULE_NAME].genres = '';
    }
    return meta[MODULE_NAME];
}

/**
 * Persist the current chat metadata to the server.
 */
function saveStore() {
    if (typeof ctx().saveMetadata === 'function') {
        ctx().saveMetadata();
    }
}

/**
 * {{chat_genres}} handler — returns the genres string for the current chat.
 */
function chatGenresHandler() {
    const store = getStore();
    return (store && store.genres) ? store.genres : '';
}

/**
 * {{genre}} handler — assembles the genre_switch block with the genres interpolated
 * directly (no reliance on nested macro resolution). Returns '' when disabled or empty,
 * so a preset that references {{genre}} injects nothing.
 */
function genreHandler() {
    const store = getStore();
    if (!store || !store.enabled || !store.genres) {
        return '';
    }
    const genres = store.genres;
    return `<genre_switch state=enabled>
- Genre of the role-play: From now on, apply the following genres to all messages, regardless of anything that came before this point.
- Genres to be applied: ${genres}
</genre_switch>`;
}

/**
 * Register the {{genre}} and {{chat_genres}} macros.
 * Prefers the Macros 2.0 API (ctx.macros.register, ST >= 1.15.0), falls back to the
 * legacy ctx.registerMacro if available.
 */
function registerMacros() {
    if (macrosRegistered) return;
    const context = ctx();

    const register = (name, handler, description) => {
        if (context.macros && typeof context.macros.register === 'function') {
            context.macros.register(name, { description, handler });
            return true;
        }
        if (typeof context.registerMacro === 'function') {
            context.registerMacro(name, handler);
            return true;
        }
        console.warn(`[${MODULE_NAME}] No macro registration API available; {{${name}}} will not resolve.`);
        return false;
    };

    const okGenre = register('genre', genreHandler, 'Assembled genre directive block for the current chat (empty when disabled).');
    const okChat = register('chat_genres', chatGenresHandler, 'The genres string for the current chat.');

    // Only mark registered if at least one API path was available, so a later
    // APP_READY can retry if the macro engine wasn't ready yet.
    macrosRegistered = okGenre || okChat;
}

/**
 * Inject the Genres button into a single message's extraMesButtons container,
 * if it isn't already there.
 */
function addButtonToMes($mes) {
    const $buttons = $mes.find('.extraMesButtons').first();
    if ($buttons.length === 0) return;
    if ($buttons.find(BUTTON_SELECTOR).length > 0) return;
    $buttons.append(BUTTON_HTML);
}

/**
 * Inject the button into the message template (covers future messages) and into
 * every already-rendered message.
 */
function addButtonToTemplateAndMessages() {
    const $tplButtons = $('#message_template .extraMesButtons').first();
    if ($tplButtons.length && $tplButtons.find(BUTTON_SELECTOR).length === 0) {
        $tplButtons.append(BUTTON_HTML);
    }
    $('#chat .mes').each(function () {
        addButtonToMes($(this));
    });
    refreshButtonStates();
}

/**
 * Apply the active-color class to every Genres button based on the current chat's
 * enabled state. The state is per-chat, so all buttons reflect the same value.
 */
function refreshButtonStates() {
    const store = getStore();
    const enabled = !!(store && store.enabled);
    $(BUTTON_SELECTOR).toggleClass('enabled', enabled);
}

/**
 * Open the popup to enable/disable genres and edit the genres string for the
 * current chat. Saves to chat metadata on confirm and refreshes button states.
 */
async function openGenrePopup() {
    const context = ctx();
    const store = getStore();
    const currentEnabled = !!(store && store.enabled);
    const currentGenres = (store && store.genres) ? store.genres : '';

    const form = $(`
        <div class="genre-popup">
            <h3>Genres</h3>
            <label class="genre-enable-row">
                <input type="checkbox" id="genre_enable" ${currentEnabled ? 'checked' : ''}/>
                <span>Enable genres for this chat</span>
            </label>
            <label class="genre-textarea-label" for="genre_text">Genres</label>
            <textarea id="genre_text" rows="3" placeholder="e.g. Romance, Angst, Hurt/Comfort">${escapeHtml(currentGenres)}</textarea>
            <small>When enabled, the <code>{{genre}}</code> macro injects this block into your preset. When disabled, <code>{{genre}}</code> is empty.</small>
        </div>
    `);

    const Popup = context.Popup;
    const POPUP_TYPE = context.POPUP_TYPE;
    const POPUP_RESULT = context.POPUP_RESULT;

    if (!Popup || !POPUP_TYPE || !POPUP_RESULT) {
        console.warn(`[${MODULE_NAME}] Popup API unavailable.`);
        return;
    }

    const popup = new Popup(form, POPUP_TYPE.CONFIRM, '', {
        okButton: 'Save',
        cancelButton: 'Cancel',
        wide: false,
    });

    const result = await popup.show();

    if (result === POPUP_RESULT.AFFIRMATIVE) {
        const fresh = getStore();
        fresh.enabled = !!form.find('#genre_enable').prop('checked');
        fresh.genres = (form.find('#genre_text').val() || '').toString().trim();
        saveStore();
        refreshButtonStates();
    }
}

/**
 * Minimal HTML escaper for the textarea default value.
 */
function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

/**
 * Ensure buttons exist on a freshly added/rendered message.
 */
function ensureButtonsOnMessages() {
    $('#chat .mes').each(function () {
        addButtonToMes($(this));
    });
    refreshButtonStates();
}

// --- Event wiring -----------------------------------------------------------

let appInitialized = false;

/**
 * One-time app init: register macros and inject the button into the template
 * and existing messages. Guarded so it's safe to call from multiple events.
 */
function initApp() {
    if (appInitialized) return;
    appInitialized = true;
    registerMacros();
    addButtonToTemplateAndMessages();
}

jQuery(async () => {
    const context = ctx();
    const eventSource = context.eventSource;
    const event_types = context.event_types;

    // Delegated click/keyboard handler — buttons are recreated when messages re-render.
    $(document).on('click', BUTTON_SELECTOR, function (e) {
        e.stopPropagation();
        openGenrePopup();
    });
    $(document).on('keydown', BUTTON_SELECTOR, function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            openGenrePopup();
        }
    });

    if (eventSource && event_types) {
        eventSource.on(event_types.APP_READY, initApp);
        eventSource.on(event_types.CHAT_CHANGED, () => { initApp(); ensureButtonsOnMessages(); });
        eventSource.on(event_types.MESSAGE_SENT, () => { initApp(); ensureButtonsOnMessages(); });
        eventSource.on(event_types.MESSAGE_RECEIVED, () => { initApp(); ensureButtonsOnMessages(); });
    } else {
        console.warn(`[${MODULE_NAME}] Event system unavailable; relying on DOM-ready init only.`);
    }

    // Late-load fallback: if the macro registration API is already available at
    // DOM-ready (APP_READY already fired), init now. Only do this when the API
    // is actually present so registerMacros() doesn't mark itself done prematurely.
    if (context.macros?.register || typeof context.registerMacro === 'function') {
        initApp();
    } else {
        // No macro API yet and no events: best-effort button injection so the UI
        // works even if macro registration has to wait for APP_READY.
        addButtonToTemplateAndMessages();
    }
});