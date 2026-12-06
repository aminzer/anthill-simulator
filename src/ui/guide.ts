import { t, type Topic } from '../i18n';

/**
 * The built-in guide: a drawer of chapters about how real ants live, with tips on
 * what to try in the simulator along the way. Chapters open and close on their own.
 */
export class Guide {
  private readonly root: HTMLElement;
  private readonly title = document.createElement('h2');
  private readonly closeButton = document.createElement('button');
  private readonly body = document.createElement('div');
  private readonly sections = new Map<string, HTMLDetailsElement>();
  private readonly onToggle: (open: boolean) => void;

  constructor(root: HTMLElement, onToggle: (open: boolean) => void) {
    this.root = root;
    this.onToggle = onToggle;

    const header = document.createElement('header');
    this.closeButton.type = 'button';
    this.closeButton.className = 'close';
    this.closeButton.textContent = '×';
    this.closeButton.addEventListener('click', () => this.close());
    header.append(this.title, this.closeButton);

    this.body.className = 'topics';
    root.append(header, this.body);
    this.localize();
  }

  /** Writes the guide out in the language in force. Chapters that were open stay open. */
  localize(): void {
    const strings = t().guide;
    this.title.textContent = strings.title;
    this.closeButton.title = strings.closeHint;
    this.closeButton.setAttribute('aria-label', strings.closeLabel);

    const first = this.sections.size === 0;
    const sections = strings.topics.map((topic, index) => {
      const section = renderTopic(topic);
      // The first chapter starts open; after that, whatever the reader had open.
      section.open = first ? index === 0 : this.sections.get(topic.id)?.open === true;
      this.sections.set(topic.id, section);
      return section;
    });
    this.body.replaceChildren(...sections);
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
  return t().guide.topics.find((topic) => topic.id === id)?.title ?? '';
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
