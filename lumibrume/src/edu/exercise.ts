// Fenêtre d'exercice (HTML par-dessus la 3D). Il faut 3 bonnes réponses pour rallumer une lanterne.
import { sfx } from '../audio';
import { recordAnswer, SUBJECTS, type LanternSubject, type Profile } from '../save';
import { numberMatches, pickQuestion, type Question } from './questions';

const SUBJECT_STYLE: Record<LanternSubject, { label: string; cls: string }> = {
  francais: { label: 'Français', cls: 'fr' },
  maths: { label: 'Maths', cls: 'ma' },
  anglais: { label: 'Anglais', cls: 'en' },
  mixte: { label: 'Tout mélangé', cls: 'mx' },
};

const PRAISE = ['Bravo !', 'Exact !', 'Super !', 'Bien joué !', 'Parfait !'];

export class ExercisePanel {
  private el = document.getElementById('exo')!;
  private title = this.el.querySelector<HTMLElement>('.exo-title')!;
  private tag = this.el.querySelector<HTMLElement>('.exo-subject')!;
  private dots = this.el.querySelector<HTMLElement>('.exo-dots')!;
  private notion = this.el.querySelector<HTMLElement>('.exo-notion')!;
  private prompt = this.el.querySelector<HTMLElement>('.exo-prompt')!;
  private answers = this.el.querySelector<HTMLElement>('.exo-answers')!;
  private feedback = this.el.querySelector<HTMLElement>('.exo-feedback')!;
  private closeBtn = this.el.querySelector<HTMLButtonElement>('.exo-close')!;

  private subject: LanternSubject = 'francais';
  private required = 3;
  private asked = 0;
  private correct = 0;
  private q: Question | null = null;
  private recent: string[] = [];
  private typed = '';
  private locked = false;
  private onDone: (success: boolean) => void = () => {};
  open = false;

  constructor(private getProfile: () => Profile, private persist: () => void) {
    this.closeBtn.addEventListener('click', () => this.close(false));
    addEventListener('keydown', (e) => {
      if (!this.open || !this.q) return;
      if (e.key === 'Escape') {
        this.close(false);
        return;
      }
      if (this.locked) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          this.el.querySelector<HTMLButtonElement>('.exo-next')?.click();
        }
        return;
      }
      if (this.q.kind === 'number') {
        if (/^[0-9]$/.test(e.key)) this.type(e.key);
        else if (e.key === ',' || e.key === '.') this.type(',');
        else if (e.key === 'Backspace') this.type('⌫');
        else if (e.key === 'Enter') this.submit(this.typed);
      } else if (/^[1-4]$/.test(e.key) && this.q.choices) {
        const c = this.q.choices[Number(e.key) - 1];
        if (c) this.submit(c);
      }
    });
  }

  start(subject: LanternSubject, title: string, required: number, onDone: (success: boolean) => void): void {
    this.subject = subject;
    this.required = required;
    this.asked = 0;
    this.correct = 0;
    this.onDone = onDone;
    this.open = true;
    this.title.textContent = title;
    this.tag.textContent = SUBJECT_STYLE[subject].label;
    this.el.dataset.subject = SUBJECT_STYLE[subject].cls;
    this.el.hidden = false;
    this.next();
  }

  private renderDots(): void {
    this.dots.innerHTML = Array.from({ length: this.required }, (_, i) => `<span class="${i < this.correct ? 'on' : ''}"></span>`).join('');
  }

  private next(): void {
    const profile = this.getProfile();
    const subj = this.subject === 'mixte' ? SUBJECTS[this.asked % 3] : this.subject;
    this.asked++;
    this.q = pickQuestion(subj, profile.stats[subj], this.recent);
    this.tag.textContent = this.subject === 'mixte' ? SUBJECT_STYLE[subj].label : SUBJECT_STYLE[this.subject].label;
    this.el.dataset.subject = SUBJECT_STYLE[subj].cls;
    this.recent.push(this.q.key);
    if (this.recent.length > 12) this.recent.shift();
    this.locked = false;
    this.typed = '';
    this.renderDots();
    this.notion.textContent = this.q.notion;
    this.prompt.textContent = this.q.prompt;
    this.feedback.hidden = true;
    this.feedback.className = 'exo-feedback';
    this.answers.innerHTML = '';
    if (this.q.kind === 'choice') {
      this.answers.className = 'exo-answers choices';
      this.q.choices!.forEach((c, i) => {
        const b = document.createElement('button');
        b.className = 'choice';
        b.innerHTML = `<span class="k">${i + 1}</span><span class="t"></span>`;
        b.querySelector('.t')!.textContent = c;
        b.addEventListener('click', () => this.submit(c));
        this.answers.append(b);
      });
    } else {
      this.answers.className = 'exo-answers number';
      const display = document.createElement('div');
      display.className = 'num-display';
      display.textContent = '?';
      const pad = document.createElement('div');
      pad.className = 'keypad';
      for (const k of ['7', '8', '9', '4', '5', '6', '1', '2', '3', ',', '0', '⌫']) {
        const b = document.createElement('button');
        b.textContent = k;
        b.addEventListener('click', () => this.type(k));
        pad.append(b);
      }
      const ok = document.createElement('button');
      ok.className = 'validate';
      ok.textContent = 'Valider';
      ok.addEventListener('click', () => this.submit(this.typed));
      this.answers.append(display, pad, ok);
    }
  }

  private type(k: string): void {
    if (this.locked) return;
    if (k === '⌫') this.typed = this.typed.slice(0, -1);
    else if (k === ',' && (this.typed.includes(',') || !this.typed)) return;
    else if (this.typed.length < 9) this.typed += k;
    const d = this.answers.querySelector('.num-display');
    if (d) d.textContent = this.typed || '?';
  }

  private submit(given: string): void {
    if (this.locked || !this.q || !given) return;
    const q = this.q;
    const ok = q.kind === 'number' ? numberMatches(given, q.answer) : given === q.answer;
    this.locked = true;
    recordAnswer(this.getProfile(), q.subject, q.notion, ok, q.prompt, given, q.kind === 'number' ? q.answer.replace('.', ',') : q.answer);
    this.persist();

    // Marquer les boutons
    this.answers.querySelectorAll<HTMLButtonElement>('button.choice').forEach((b) => {
      const t = b.querySelector('.t')!.textContent;
      if (t === q.answer) b.classList.add('right');
      else if (t === given) b.classList.add('wrong');
      b.disabled = true;
    });
    const disp = this.answers.querySelector('.num-display');
    if (disp) disp.classList.add(ok ? 'right' : 'wrong');

    if (ok) this.correct++;
    if (ok) sfx.right();
    else sfx.wrong();
    this.renderDots();
    const done = this.correct >= this.required;
    this.feedback.hidden = false;
    this.feedback.className = `exo-feedback ${ok ? 'ok' : 'ko'}`;
    const answerText = q.kind === 'number' ? q.answer.replace('.', ',') : q.answer;
    this.feedback.innerHTML = `<strong></strong><p></p><button class="exo-next"></button>`;
    this.feedback.querySelector('strong')!.textContent = ok ? PRAISE[Math.floor(Math.random() * PRAISE.length)] : `Pas tout à fait… La réponse était : ${answerText}`;
    this.feedback.querySelector('p')!.textContent = q.explain;
    const next = this.feedback.querySelector<HTMLButtonElement>('.exo-next')!;
    next.textContent = done ? 'Rallumer la lanterne ✦' : 'Question suivante';
    next.addEventListener('click', () => {
      if (done) this.close(true);
      else this.next();
    });
    next.focus({ preventScroll: true });
  }

  close(success: boolean): void {
    if (!this.open) return;
    this.open = false;
    this.el.hidden = true;
    this.q = null;
    this.onDone(success);
  }
}
