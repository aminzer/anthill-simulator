import { LANGUAGES, t, type Language } from '../i18n';

/** How long a delete button waits for the second click that confirms it. */
const CONFIRM_MS = 4000;

const DOWNLOAD_ICON =
  '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5a.75.75 0 0 1 .75.75v6.1l2-2a.75.75 0 1 1 1.06 1.06l-3.28 3.28a.75.75 0 0 1-1.06 0L4.19 7.41a.75.75 0 0 1 1.06-1.06l2 2v-6.1A.75.75 0 0 1 8 1.5zM2.75 11a.75.75 0 0 1 .75.75V13h9v-1.25a.75.75 0 0 1 1.5 0v1.5c0 .7-.55 1.25-1.25 1.25h-9.5C2.55 14.5 2 13.95 2 13.25v-1.5a.75.75 0 0 1 .75-.75z"/></svg>';
const DELETE_ICON =
  '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.2 1.5h3.6a1 1 0 0 1 1 1V3H13a.75.75 0 0 1 0 1.5h-.4l-.5 8.6a1.5 1.5 0 0 1-1.5 1.4H5.4a1.5 1.5 0 0 1-1.5-1.4l-.5-8.6H3A.75.75 0 0 1 3 3h2.2v-.5a1 1 0 0 1 1-1zm.5 1.5h2.6v-.2H6.7zM4.9 4.5l.5 8.5h5.2l.5-8.5zm1.9 1.7c.3 0 .6.3.6.6v3.9a.6.6 0 0 1-1.2 0V6.8c0-.3.3-.6.6-.6zm2.4 0c.3 0 .6.3.6.6v3.9a.6.6 0 0 1-1.2 0V6.8c0-.3.3-.6.6-.6z"/></svg>';

/** One save, as the menu lists it. */
export interface SaveRow {
  id: string;
  /** The moment of the run that was saved, and how the colony stood. */
  title: string;
  /** When the save was made. */
  detail: string;
}

export interface MenuHandlers {
  /** The menu opened or closed. */
  toggled(open: boolean): void;
  /** Keep the simulation on screen as a new save. */
  save(): void;
  load(id: string): void;
  /** Hand a save to the user as a file. */
  download(id: string): void;
  remove(id: string): void;
  loadFromFile(file: File): void;
  /** A new simulation on a map picked at random. */
  random(): void;
  /** The map on screen again, from its first day. */
  restart(): void;
  setLanguage(language: Language): void;
}

/** The levels of the menu: the short list it opens on, and what its items lead to. */
export type MenuPage = 'main' | 'new' | 'load' | 'settings';

/**
 * The main menu: starting a new simulation, saving and loading. It opens on a short list;
 * the details of an item are one level down. It covers the whole page, and nothing under
 * it can be reached until it is closed.
 */
export class Menu {
  private readonly root: HTMLElement;
  private readonly dialog: HTMLElement;
  private readonly handlers: MenuHandlers;
  private readonly title = el('menu-title');
  private readonly backButton = el('btn-menu-back');
  private readonly pages: HTMLElement[];
  private page: MenuPage = 'main';
  private readonly languageSelect = el<HTMLSelectElement>('language');
  private readonly saveCount = el('save-count');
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
    this.pages = Array.from(root.querySelectorAll<HTMLElement>('[data-page]'));

    el('btn-menu-close').addEventListener('click', () => this.close());
    this.backButton.addEventListener('click', () => this.show('main'));
    // A press on the dimmed page around the menu closes it.
    root.addEventListener('pointerdown', (event) => {
      if (event.target === root) this.close();
    });

    el('btn-resume').addEventListener('click', () => this.close());
    el('btn-new').addEventListener('click', () => this.show('new'));
    el('btn-load').addEventListener('click', () => this.show('load'));
    el('btn-settings').addEventListener('click', () => this.show('settings'));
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

    for (const { id, name } of LANGUAGES) {
      const option = document.createElement('option');
      option.value = id;
      // A language is always named in itself, so that it can be found by someone who reads no other.
      option.lang = id;
      option.textContent = name;
      this.languageSelect.append(option);
    }
    this.languageSelect.addEventListener('change', () => {
      const chosen = LANGUAGES.find((entry) => entry.id === this.languageSelect.value);
      if (chosen) handlers.setLanguage(chosen.id);
    });
  }

  /** Marks the language in force and puts the menu's own words into it. */
  localize(language: Language): void {
    this.languageSelect.value = language;
    setText(this.title, pageTitle(this.page));
  }

  get isOpen(): boolean {
    return !this.root.hasAttribute('hidden');
  }

  /** Opens the menu on its first level, or straight on one of the others for a shortcut that leads there. */
  open(page: MenuPage = 'main'): void {
    if (!this.isOpen) this.setOpen(true);
    this.show(page);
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

  /** One step out: from a deeper level to the first one, from the first one out of the menu. */
  back(): void {
    if (this.page === 'main') this.close();
    else this.show('main');
  }

  /** Lists the saves kept in the browser, in the order given. */
  setSaves(saves: readonly SaveRow[]): void {
    this.arm(null);
    setText(this.saveCount, String(saves.length));
    this.saveCount.hidden = saves.length === 0;
    this.saveList.replaceChildren(...saves.map((save) => this.row(save)));
    this.saveList.hidden = saves.length === 0;
    this.noSaves.hidden = saves.length > 0;
    this.savesNote.hidden = saves.length === 0;
  }

  private row(save: SaveRow): HTMLElement {
    const item = document.createElement('li');

    // The description of a save is itself the button that carries on from it.
    const what = document.createElement('button');
    what.type = 'button';
    what.className = 'what';
    what.title = t().saves.loadHint;
    const title = document.createElement('b');
    title.textContent = save.title;
    const detail = document.createElement('small');
    detail.textContent = save.detail;
    what.append(title, detail);
    what.addEventListener('click', () => this.handlers.load(save.id));

    const download = document.createElement('button');
    download.type = 'button';
    download.className = 'tool';
    download.innerHTML = DOWNLOAD_ICON;
    download.title = t().saves.downloadHint;
    download.setAttribute('aria-label', t().saves.downloadHint);
    download.addEventListener('click', () => this.handlers.download(save.id));

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'tool delete';
    const question = document.createElement('span');
    question.textContent = t().saves.deleteQuestion;
    remove.innerHTML = DELETE_ICON;
    remove.append(question);
    remove.title = t().saves.deleteHint;
    remove.setAttribute('aria-label', t().saves.deleteHint);
    // Deleting cannot be undone, so it takes two clicks: the first one only asks.
    remove.addEventListener('click', () => {
      if (this.armed === remove) {
        this.arm(null);
        this.handlers.remove(save.id);
      } else {
        this.arm(remove);
      }
    });

    item.append(what, download, remove);
    return item;
  }

  /** Turns one delete button into a question and any other back. Left unanswered, the question goes away. */
  private arm(button: HTMLButtonElement | null): void {
    window.clearTimeout(this.confirmTimer);
    if (this.armed) {
      this.armed.classList.remove('armed');
      this.armed.title = t().saves.deleteHint;
    }
    this.armed = button;
    if (!button) return;
    button.classList.add('armed');
    button.title = t().saves.deleteConfirmHint;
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

  private show(page: MenuPage): void {
    this.arm(null);
    this.page = page;
    for (const section of this.pages) section.hidden = section.dataset.page !== page;
    setText(this.title, pageTitle(page));
    this.backButton.hidden = page === 'main';
    // Focus goes to the menu itself: the button just pressed may be gone from view, and
    // Space or Enter must not press whatever happens to stand in its place.
    this.dialog.focus();
  }
}

function pageTitle(page: MenuPage): string {
  const titles = t().menu;
  switch (page) {
    case 'main':
      return titles.main;
    case 'new':
      return titles.newSimulation;
    case 'load':
      return titles.load;
    case 'settings':
      return titles.settings;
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
