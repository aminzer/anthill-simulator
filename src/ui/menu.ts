/** How long a delete button waits for the second click that confirms it. */
const CONFIRM_MS = 4000;

const PLAY_ICON =
  '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.2 2.6v10.8a0.7 0.7 0 0 0 1.06 0.6l8.6-5.4a0.7 0.7 0 0 0 0-1.2l-8.6-5.4a0.7 0.7 0 0 0-1.06 0.6z"/></svg>';
const DOWNLOAD_ICON =
  '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5a.75.75 0 0 1 .75.75v6.1l2-2a.75.75 0 1 1 1.06 1.06l-3.28 3.28a.75.75 0 0 1-1.06 0L4.19 7.41a.75.75 0 0 1 1.06-1.06l2 2v-6.1A.75.75 0 0 1 8 1.5zM2.75 11a.75.75 0 0 1 .75.75V13h9v-1.25a.75.75 0 0 1 1.5 0v1.5c0 .7-.55 1.25-1.25 1.25h-9.5C2.55 14.5 2 13.95 2 13.25v-1.5a.75.75 0 0 1 .75-.75z"/></svg>';
const DELETE_ICON =
  '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.2 1.5h3.6a1 1 0 0 1 1 1V3H13a.75.75 0 0 1 0 1.5h-.4l-.5 8.6a1.5 1.5 0 0 1-1.5 1.4H5.4a1.5 1.5 0 0 1-1.5-1.4l-.5-8.6H3A.75.75 0 0 1 3 3h2.2v-.5a1 1 0 0 1 1-1zm.5 1.5h2.6v-.2H6.7zM4.9 4.5l.5 8.5h5.2l.5-8.5zm1.9 1.7c.3 0 .6.3.6.6v3.9a.6.6 0 0 1-1.2 0V6.8c0-.3.3-.6.6-.6zm2.4 0c.3 0 .6.3.6.6v3.9a.6.6 0 0 1-1.2 0V6.8c0-.3.3-.6.6-.6z"/></svg>';

/** One save, as the menu lists it. */
export interface SaveRow {
  id: string;
  /** The moment of the run that was saved, and how the colony stood. */
  title: string;
  /** The world's key and when the save was made. */
  detail: string;
}

export interface MenuHandlers {
  /** The menu opened or closed. */
  toggled(open: boolean): void;
  /** Keep the world on screen as a new save. */
  save(): void;
  load(id: string): void;
  /** Hand a save to the user as a file. */
  download(id: string): void;
  remove(id: string): void;
  loadFromFile(file: File): void;
  /** A new world from a key the user typed. */
  generate(key: string): void;
  /** A new world from a key picked at random. */
  random(): void;
  /** The world on screen again, from its first day. */
  restart(): void;
}

/**
 * The main menu: saving, loading and starting a new world. It covers the whole page,
 * and nothing under it can be reached until it is closed.
 */
export class Menu {
  private readonly root: HTMLElement;
  private readonly dialog: HTMLElement;
  private readonly handlers: MenuHandlers;
  private readonly seed = el('menu-seed');
  private readonly keyInput = el<HTMLInputElement>('seed');
  private readonly createButton = el<HTMLButtonElement>('btn-generate');
  private readonly saveList = el('save-list');
  private readonly noSaves = el('save-none');
  private readonly savesNote = el('save-note');
  /** The delete button that has been clicked once and is waiting for the click that confirms it. */
  private armed: HTMLButtonElement | null = null;
  private confirmTimer = 0;

  constructor(root: HTMLElement, handlers: MenuHandlers) {
    this.root = root;
    this.handlers = handlers;
    this.dialog = root.querySelector('[role="dialog"]') as HTMLElement;

    el('btn-menu-close').addEventListener('click', () => this.close());
    // A press on the dimmed page around the menu closes it.
    root.addEventListener('pointerdown', (event) => {
      if (event.target === root) this.close();
    });

    el('btn-save-browser').addEventListener('click', () => handlers.save());
    const fileInput = el<HTMLInputElement>('save-file');
    el('btn-load-file').addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', () => {
      const file = fileInput.files?.[0];
      // Cleared so that picking the same file again still counts as a change.
      fileInput.value = '';
      if (file) handlers.loadFromFile(file);
    });

    el('btn-random').addEventListener('click', () => handlers.random());
    el('btn-restart').addEventListener('click', () => handlers.restart());
    this.keyInput.addEventListener('input', () => this.showKeyState());
    el<HTMLFormElement>('key-form').addEventListener('submit', (event) => {
      event.preventDefault();
      const key = this.keyInput.value.trim();
      if (key !== '') handlers.generate(key);
    });
  }

  get isOpen(): boolean {
    return !this.root.hasAttribute('hidden');
  }

  open(): void {
    if (this.isOpen) return;
    this.keyInput.value = '';
    this.showKeyState();
    this.setOpen(true);
    // Focus goes to the menu itself, so that Space or Enter does not press the button that opened it.
    this.dialog.focus();
  }

  close(): void {
    if (!this.isOpen) return;
    this.setOpen(false);
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  }

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }

  /** Shows the key of the world on screen. */
  setSeed(seed: number): void {
    setText(this.seed, String(seed));
  }

  /** Lists the saves kept in the browser, in the order given. */
  setSaves(saves: readonly SaveRow[]): void {
    this.arm(null);
    this.saveList.replaceChildren(...saves.map((save) => this.row(save)));
    this.saveList.hidden = saves.length === 0;
    this.noSaves.hidden = saves.length > 0;
    this.savesNote.hidden = saves.length === 0;
  }

  private row(save: SaveRow): HTMLElement {
    const item = document.createElement('li');

    const what = document.createElement('div');
    what.className = 'what';
    const title = document.createElement('b');
    title.textContent = save.title;
    const detail = document.createElement('small');
    detail.textContent = save.detail;
    what.append(title, detail);

    // An icon, not a word: the Russian for "load" also means "download", which is the button next to it.
    const load = document.createElement('button');
    load.type = 'button';
    load.className = 'tool play';
    load.innerHTML = PLAY_ICON;
    load.title = 'Продолжить с этого сохранения';
    load.setAttribute('aria-label', 'Продолжить с этого сохранения');
    load.addEventListener('click', () => this.handlers.load(save.id));

    const download = document.createElement('button');
    download.type = 'button';
    download.className = 'tool';
    download.innerHTML = DOWNLOAD_ICON;
    download.title = 'Скачать сохранение файлом';
    download.setAttribute('aria-label', 'Скачать сохранение файлом');
    download.addEventListener('click', () => this.handlers.download(save.id));

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'tool delete';
    remove.innerHTML = `${DELETE_ICON}<span>Удалить?</span>`;
    remove.title = 'Удалить сохранение';
    remove.setAttribute('aria-label', 'Удалить сохранение');
    // Deleting cannot be undone, so it takes two clicks: the first one only asks.
    remove.addEventListener('click', () => {
      if (this.armed === remove) {
        this.arm(null);
        this.handlers.remove(save.id);
      } else {
        this.arm(remove);
      }
    });

    item.append(what, load, download, remove);
    return item;
  }

  /** Turns one delete button into a question and any other back. Left unanswered, the question goes away. */
  private arm(button: HTMLButtonElement | null): void {
    window.clearTimeout(this.confirmTimer);
    if (this.armed) {
      this.armed.classList.remove('armed');
      this.armed.title = 'Удалить сохранение';
    }
    this.armed = button;
    if (!button) return;
    button.classList.add('armed');
    button.title = 'Нажмите ещё раз, чтобы удалить';
    this.confirmTimer = window.setTimeout(() => this.arm(null), CONFIRM_MS);
  }

  private setOpen(open: boolean): void {
    this.arm(null);
    this.root.hidden = !open;
    // Everything else on the page is out of reach of the mouse and the Tab key while the menu is up.
    for (const other of Array.from(this.root.parentElement?.children ?? [])) {
      if (other !== this.root && other instanceof HTMLElement && !other.classList.contains('toast')) other.inert = open;
    }
    this.handlers.toggled(open);
  }

  private showKeyState(): void {
    this.createButton.disabled = this.keyInput.value.trim() === '';
  }
}

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing element #${id}`);
  return found as T;
}

function setText(node: HTMLElement, text: string): void {
  if (node.textContent !== text) node.textContent = text;
}
