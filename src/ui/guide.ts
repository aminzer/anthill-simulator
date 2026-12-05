import { TOPICS, type Topic } from './guide-content';

/**
 * The built-in guide: a drawer of chapters that explain what the simulation
 * does and how that compares with real ants. Chapters open and close on their own.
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

    const lead = document.createElement('p');
    lead.className = 'lead';
    lead.textContent =
      'Как устроена эта симуляция и что в ней взято из жизни настоящих муравьёв. В каждой теме отдельно сказано, чем модель проще природы.';

    const body = document.createElement('div');
    body.className = 'topics';
    body.append(lead);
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

  if (topic.intro) {
    const intro = document.createElement('p');
    intro.className = 'intro';
    intro.textContent = topic.intro;
    section.append(intro);
  }
  section.append(block('В симуляции', 'sim', topic.sim), block('В природе', 'nature', topic.nature));
  if (topic.gaps && topic.gaps.length > 0) section.append(block('Чем симуляция проще природы', 'gaps', topic.gaps));
  return section;
}

function block(heading: string, kind: string, items: string[]): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = `block ${kind}`;
  const title = document.createElement('h3');
  title.textContent = heading;
  const list = document.createElement('ul');
  for (const text of items) {
    const item = document.createElement('li');
    item.textContent = text;
    list.append(item);
  }
  wrap.append(title, list);
  return wrap;
}
