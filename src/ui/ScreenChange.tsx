import { Component } from 'react';
import { useLocation, useNavigationType } from 'react-router';
import { calm } from '../app/device';
import { cameFrom, moveBetween, setCameBack, takeBackTap, type Move } from '../app/move';
import { scrollArea } from '../app/scroll';
import { ghost, haunt } from './ghost';

// From one screen to the next: the old one goes out while the new one comes in,
// and a coffee that is on both flies from its place on the one to its place on the
// other. A coffee's card goes along with its picture: it unfolds into the coffee's own
// page, and folds up again on the way back. Here is what goes where; how it moves is in
// src/motion.css. Nothing here ever takes a tap, so the new screen works from its first
// moment.
export function ScreenChange() {
  const { pathname, key } = useLocation();
  return <Change pathname={pathname} visit={key} how={useNavigationType()} />;
}

interface Visit { pathname: string; visit: string; how: ReturnType<typeof useNavigationType> }
interface Picture { names: string; box: DOMRect; twin: HTMLElement }
interface Card { coffee: string; box: DOMRect; twin: HTMLElement }
interface Old { move: Move; tapped: boolean; copy: HTMLElement | null; pictures: Picture[]; cards: Card[]; button?: DOMRect }

const OVER_MS = 1200; // the longest movement of a change has ended. What appears after that didn't come with it
const GROW_MS = 380;
const SHUT_MS = 300; // the way back is shorter
const folded = (by: number, corners: string) => `inset(0 0 ${by}px round ${corners})`;
const TABS_MS = 300; // the tab bar comes up again after a screen without one
const BIG = 2; // screens. A list longer than that is copied row by row

// A class, because only a class gets a turn between K's tap and the change
// (getSnapshotBeforeUpdate), while the old screen is still there to be copied.
class Change extends Component<Visit> {
  private places = new Map<string, number>(); // how far each visit was scrolled, and each address the last time
  private leaving: HTMLElement | null = null;
  private over = 0;
  private flying = new Map<HTMLElement, HTMLElement>(); // the picture on the new screen, and what flies to it

  componentDidMount() {
    this.moves('start');
    scrollArea().addEventListener('scroll', () => this.keep(scrollArea().scrollTop), { passive: true });
  }

  // What src/motion.css goes by
  private moves(how: Move | 'start' | 'open' | 'shut') {
    const { dataset } = document.documentElement;
    dataset.move = how;
    clearTimeout(this.over);
    this.over = window.setTimeout(() => { dataset.move = 'none'; }, OVER_MS);
  }

  private keep(top: number) {
    this.places.set(this.props.visit + this.props.pathname, top).set(this.props.pathname, top);
  }

  getSnapshotBeforeUpdate(last: Visit): Old | null {
    const { pathname, how } = this.props;
    if (last.pathname === pathname) {
      if (last.visit !== this.props.visit) takeBackTap(); // back within one screen, as on the map of the places
      return null;
    }
    const tapped = takeBackTap();
    setCameBack(tapped || how === 'POP');
    const move = moveBetween(last.pathname, pathname, how === 'POP' && !tapped, tapped);
    const screen = scrollArea().querySelector<HTMLElement>(':scope > main');
    const old = move === 'none' || calm() || !screen ? { move, tapped, copy: null, pictures: [], cards: [] } : { move, tapped, ...this.copyOf(screen) };
    this.clear();
    return old;
  }

  componentDidUpdate(last: Visit, _: unknown, old: Old | null) {
    const { pathname, visit, how } = this.props;
    const area = scrollArea();
    if (old) delete document.documentElement.dataset.move; // the new screen stands still while it is measured
    // A new screen starts at its top, and going back finds a long list where it was
    // left. A tap on the tab K is already on goes up to the top.
    if (visit !== last.visit || pathname !== last.pathname || how !== last.how) {
      const top = this.places.get(how === 'POP' ? visit + pathname : old?.tapped ? pathname : '') ?? 0;
      area.scrollTo({ top, behavior: old || calm() ? 'instant' : 'smooth' });
      this.keep(top);
    }
    if (!old) return;
    const names = old.pictures.map((p) => p.names);
    const landings = [...area.querySelectorAll<HTMLElement>('[data-fly]')].flatMap((picture) => {
      const from = old.pictures[cameFrom(picture.dataset.fly!, names)];
      const box = from && picture.getBoundingClientRect();
      return box && !outOfView(box) ? [{ from, picture, box }] : [];
    });
    const card = old.move === 'forward' || old.move === 'back' ? [...area.querySelectorAll<HTMLElement>('[data-card]')].flatMap((bag) => {
      const from = old.cards.find((c) => c.coffee === bag.dataset.card);
      const box = from && bag.getBoundingClientRect();
      return box && !outOfView(box) ? [{ from, bag, box }] : [];
    })[0] : undefined;
    const corners = card ? getComputedStyle(card.bag).borderRadius : '';
    const button = old.move === 'up' && old.button && area.querySelector('[data-grows]');
    const whole = button && button.getBoundingClientRect();
    const easing = getComputedStyle(area).getPropertyValue('--glide');
    const { scrollTop } = area;
    if (card) {
      card.bag.dataset.lands = '';
      card.from.twin.dataset.gone = '';
    }
    this.moves(!card ? old.move : old.move === 'forward' ? 'open' : 'shut'); // from here on nothing is measured: each time would cost K a moment
    if (old.copy) {
      const copy = this.leaving = old.copy;
      const tabs = area.querySelector(':scope > .tabs');
      const before = copy.querySelector('.tabs');
      if (tabs) before?.remove(); // the bar itself stays
      if (tabs && !before && old.move !== 'down') tabs.animate({ translate: ['0 100%', '0 0'] }, { duration: TABS_MS, easing });
      haunt(document.body, copy);
    }
    for (const { from, picture, box } of landings) this.fly(from, picture, box, scrollTop);
    // The card starts where it was, as tall as it was. Folding up, only its paper is
    // still that tall.
    if (card) {
      const { from: { box: was }, bag, box } = card;
      const more = box.height - was.height;
      const time = { duration: more > 0 ? GROW_MS : SHUT_MS, easing };
      bag.animate({ transformOrigin: ['0 0', '0 0'], transform: [`translate(${was.left - box.left}px, ${was.top - box.top}px) scale(${was.width / box.width})`, 'none'] }, time);
      if (more > 0) bag.animate({ clipPath: [folded(more, corners), folded(0, corners)] }, time);
      // In the next frame, when the browser lays everything out anyway: for a pseudo-element it does that at once.
      else requestAnimationFrame(() => bag.animate({ bottom: [`${more}px`, `${more}px`], clipPath: [folded(0, corners), folded(-more, corners)] }, { ...time, pseudoElement: '::after' }));
    }
    // The big button of a timer grows out of the one that K tapped.
    if (button && whole) {
      const { top, right, bottom, left } = old.button!;
      button.animate(
        [{ clipPath: `inset(${top - whole.top}px ${whole.right - right}px ${whole.bottom - bottom}px ${left - whole.left}px round 12px)` }, { clipPath: 'inset(0 round 24px)' }],
        { duration: GROW_MS, easing },
      );
    }
  }

  // The screen as K sees it now, also half way through its own arrival. It has only
  // what is in view, so a long History is as quick as a short one. ids stay: the
  // drawings need theirs, and the real screen comes first in the document.
  private copyOf(screen: HTMLElement): Omit<Old, 'move' | 'tapped'> {
    const pictures: Picture[] = [];
    const cards: Card[] = [];
    const twinOf = (el: HTMLElement): HTMLElement => {
      const box = el.getBoundingClientRect();
      const unseen = box.height > 0 && outOfView(box);
      const whole = !unseen && box.height < BIG * innerHeight;
      const twin = el.cloneNode(whole) as HTMLElement;
      if (unseen) twin.style.height = `${box.height}px`;
      else if (!whole) twin.append(...[...el.childNodes].map((n) => (n instanceof HTMLElement ? twinOf(n) : n.cloneNode(true))));
      else {
        both<HTMLSelectElement>(el, twin, 'select', (a, b) => { b.selectedIndex = a.selectedIndex; });
        both<HTMLElement>(el, twin, '[data-fly]', (a, b) => {
          const at = (this.flying.get(a)?.firstElementChild ?? a).getBoundingClientRect();
          b.style.visibility = '';
          if (!outOfView(at)) pictures.push({ names: a.dataset.fly!, box: at, twin: b });
        });
        both<HTMLElement>(el, twin, '[data-card]', (a, b) => {
          const box = a.getBoundingClientRect();
          if (!outOfView(box)) cards.push({ coffee: a.dataset.card!, box, twin: b });
        });
      }
      return twin;
    };
    const { top, left, width } = screen.getBoundingClientRect();
    const twin = twinOf(screen);
    Object.assign(twin.style, { position: 'absolute', top: `${top}px`, left: `${left}px`, width: `${width}px`, margin: '0', opacity: getComputedStyle(screen).opacity });
    twin.querySelectorAll('dialog').forEach((d) => d.remove());
    twin.querySelectorAll('[name]').forEach((n) => n.removeAttribute('name')); // or its radio buttons would join the real ones
    const view = document.createElement('div');
    view.append(twin);
    const tabs = scrollArea().querySelector(':scope > .tabs');
    if (tabs) view.append(tabs.cloneNode(true));
    const copy = ghost('leaving', view);
    copy.style.setProperty('--fill', getComputedStyle(screen).getPropertyValue('--fill'));
    return { copy, pictures, cards, button: screen.querySelector('[data-grows]')?.getBoundingClientRect() };
  }

  // The larger of the two is drawn, made smaller at the other end, so it is sharp all
  // the way. It lies in the area that scrolls, and so lands right if K scrolls.
  private fly({ box: a, twin }: Picture, picture: HTMLElement, b: DOMRect, scrolled: number) {
    const width = Math.max(a.width, b.width);
    const flyer = ghost('flying', (a.width > b.width ? twin : picture).cloneNode(true));
    Object.assign(flyer.style, { top: `${b.top + scrolled}px`, left: `${b.left}px`, width: `${width}px` });
    flyer.style.setProperty('--from', `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${a.width / width})`);
    flyer.style.setProperty('--to', `scale(${b.width / width})`);
    twin.style.visibility = picture.style.visibility = 'hidden';
    this.flying.set(picture, flyer);
    haunt(scrollArea(), flyer, () => { if (this.flying.get(picture) === flyer) this.land(picture); });
  }

  private land(picture: HTMLElement) {
    this.flying.get(picture)?.remove();
    this.flying.delete(picture);
    picture.style.visibility = '';
  }

  // K went on before the last change was over.
  private clear() {
    this.leaving?.remove();
    this.leaving = null;
    for (const picture of this.flying.keys()) this.land(picture);
  }

  render() {
    return null;
  }
}

const outOfView = ({ top, bottom }: DOMRect) => bottom <= 0 || top >= innerHeight;
// Each part of a screen with the same part of its copy
function both<T extends HTMLElement>(el: HTMLElement, twin: HTMLElement, selector: string, each: (a: T, b: T) => void) {
  const partsOf = (all: HTMLElement) => [...(all.matches(selector) ? [all as T] : []), ...all.querySelectorAll<T>(selector)];
  const twins = partsOf(twin);
  partsOf(el).forEach((a, i) => each(a, twins[i]));
}
