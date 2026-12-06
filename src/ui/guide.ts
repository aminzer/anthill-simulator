import { TOPICS, type Topic } from './guide-content';

/**
 * The built-in guide: a drawer of chapters about how real ants live, with tips on
 * what to try in the simulator along the way. Chapters open and close on their own.
 */
export class Guide {
  private readonly root: HTMLElement;
  private readonly sections = new Map<string, HTMLDetailsElement>();
  private readonly onToggle: (open: boolean) => void;

  constructor(root: HTMLElement, onToggle: (open: boolean) => void) {
    this.root = root;
    this.onToggle = onToggle;

    const header = document.createElement('header');
    const title = document.createElement('h2');
    title.textContent = 'Справочник';
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'close';
    close.title = 'Закрыть (Esc)';
    close.setAttribute('aria-label', 'Закрыть справочник');
    close.textContent = '×';
    close.addEventListener('click', () => this.close());
    header.append(title, close);

    const body = document.createElement('div');
    body.className = 'topics';
    TOPICS.forEach((topic, index) => {
      const section = renderTopic(topic);
      section.open = index === 0;
      this.sections.set(topic.id, section);
      body.append(section);
    });

    root.append(header, body);
  }

  get isOpen(): boolean {
    return !this.root.hidden;
  }

  /** Opens the guide, at one chapter if a topic id is given. */
  open(topicId?: string): void {
    this.root.hidden = false;
    const section = topicId ? this.sections.get(topicId) : undefined;
    if (section) {
      for (const other of this.sections.values()) other.open = other === section;
      section.scrollIntoView({ block: 'start' });
    }
    this.onToggle(true);
  }

  close(): void {
    if (this.root.hidden) return;
    this.root.hidden = true;
    this.onToggle(false);
  }

  toggle(): void {
    if (this.isOpen) this.close();
    else this.open();
  }
}

/** The title of a chapter, for links that point at it. */
export function topicTitle(id: string): string {
  return TOPICS.find((topic) => topic.id === id)?.title ?? '';
}

function renderTopic(topic: Topic): HTMLDetailsElement {
  const section = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = topic.title;
  section.append(summary);

  for (const passage of topic.body) {
    const paragraph = document.createElement('p');
    if (typeof passage === 'string') {
      paragraph.textContent = passage;
    } else {
      paragraph.className = 'hint';
      paragraph.textContent = passage.tip;
    }
    section.append(paragraph);
  }
  return section;
}
