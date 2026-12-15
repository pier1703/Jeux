// Espace parent (protégé par code) : temps de jeu, résultats, notions à retravailler, erreurs, réglages.
import { notionsOf } from '../edu/questions';
import { lastDays, SUBJECT_LABEL, SUBJECTS, todayKey, type Profile, type Quality } from '../save';

const $ = (id: string) => document.getElementById(id)!;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const pct = (ok: number, ko: number) => (ok + ko ? Math.round((ok / (ok + ko)) * 100) : 0);

export interface ParentDeps {
  profile: () => Profile;
  catName: () => string;
  persist: () => void;
  onRename: (name: string) => void;
  onResetProgress: () => void;
  onResetAll: () => void;
  onSettings: () => void;
}

export class ParentSpace {
  private gateOk: () => void = () => {};
  private gateCancel: () => void = () => {};
  private typed = '';
  private fails = 0;
  private lockedUntil = 0;
  private onClose: () => void = () => {};

  constructor(private d: ParentDeps) {
    const pad = $('gate-pad');
    pad.innerHTML = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫'].map((k) => (k ? `<button type="button">${k}</button>` : '<span></span>')).join('');
    pad.querySelectorAll('button').forEach((b) => b.addEventListener('click', () => this.key(b.textContent!)));
    $('gate-cancel').addEventListener('click', () => {
      $('gate').hidden = true;
      this.gateCancel();
    });
    addEventListener('keydown', (e) => {
      if ($('gate').hidden) return;
      if (/^[0-9]$/.test(e.key)) this.key(e.key);
      else if (e.key === 'Backspace') this.key('⌫');
      else if (e.key === 'Escape') $('gate-cancel').click();
    });
    $('parent-close').addEventListener('click', () => {
      $('parent').hidden = true;
      this.onClose();
    });
  }

  /** Demande le code parent puis appelle onOk. */
  askCode(title: string, onOk: () => void, onCancel: () => void): void {
    this.gateOk = onOk;
    this.gateCancel = onCancel;
    this.typed = '';
    $('gate-title').textContent = title;
    $('gate-msg').textContent = '';
    this.renderDots();
    $('gate').hidden = false;
  }

  private renderDots(): void {
    $('gate-dots').innerHTML = [0, 1, 2, 3].map((i) => `<span class="${i < this.typed.length ? 'on' : ''}"></span>`).join('');
  }

  private key(k: string): void {
    const now = Date.now();
    if (now < this.lockedUntil) {
      $('gate-msg').textContent = `Trop d'essais. Réessayez dans ${Math.ceil((this.lockedUntil - now) / 1000)} s.`;
      return;
    }
    if (k === '⌫') this.typed = this.typed.slice(0, -1);
    else if (this.typed.length < 4) this.typed += k;
    this.renderDots();
    if (this.typed.length < 4) return;
    if (this.typed === this.d.profile().code) {
      this.fails = 0;
      $('gate').hidden = true;
      this.gateOk();
      return;
    }
    this.fails++;
    this.typed = '';
    const card = $('gate').querySelector('.card')!;
    card.classList.remove('shake');
    void (card as HTMLElement).offsetWidth;
    card.classList.add('shake');
    if (this.fails >= 3) {
      this.lockedUntil = now + 30000;
      this.fails = 0;
      $('gate-msg').textContent = 'Code incorrect. Patientez 30 secondes.';
    } else $('gate-msg').textContent = 'Code incorrect.';
    setTimeout(() => this.renderDots(), 250);
  }

  open(onClose: () => void): void {
    this.onClose = onClose;
    this.render();
    $('parent').hidden = false;
    $('parent').querySelector('.parent-card')!.scrollTop = 0;
  }

  private render(): void {
    const p = this.d.profile();
    const days = lastDays(p);
    const maxMin = Math.max(p.dailyLimitMin || 60, ...days.map((x) => x.minutes), 1);
    const week = days.reduce((a, x) => a + x.minutes, 0);
    const today = days[days.length - 1].minutes;
    const bonus = p.bonus[todayKey()] ?? 0;

    const bars = days.map((x) => `<div class="bar-row"><span>${x.label}</span><div class="bar"><i style="width:${(x.minutes / maxMin) * 100}%"></i>${p.dailyLimitMin ? `<b style="left:${(p.dailyLimitMin / maxMin) * 100}%"></b>` : ''}</div><em>${x.minutes} min</em></div>`).join('');

    const subjects = SUBJECTS.map((s) => {
      let ok = 0, ko = 0;
      for (const st of Object.values(p.stats[s])) {
        ok += st.ok;
        ko += st.ko;
      }
      const r = pct(ok, ko);
      return `<div class="subj s-${s}"><b>${SUBJECT_LABEL[s]}</b><strong>${ok + ko ? r + ' %' : '–'}</strong><div class="bar"><i style="width:${r}%"></i></div><span>${ok + ko} réponse${ok + ko > 1 ? 's' : ''}</span></div>`;
    }).join('');

    const weak: { s: string; n: string; r: number; t: number }[] = [];
    const untried: string[] = [];
    for (const s of SUBJECTS) {
      for (const n of notionsOf(s)) {
        const st = p.stats[s][n];
        const t = st ? st.ok + st.ko : 0;
        if (!t) untried.push(`${n} (${SUBJECT_LABEL[s]})`);
        else if (st!.ok / t < 0.8) weak.push({ s: SUBJECT_LABEL[s], n, r: pct(st!.ok, st!.ko), t });
      }
    }
    weak.sort((a, b) => a.r - b.r);
    const weakHtml = weak.length
      ? `<ul class="weak">${weak.map((w) => `<li><span>${esc(w.n)} <small>${w.s}</small></span><b class="${w.r < 50 ? 'low' : ''}">${w.r} %</b><small>${w.t} rép.</small></li>`).join('')}</ul>`
      : '<p class="muted">Aucune notion sous 80 % pour l\'instant.</p>';

    const errs = p.errors.slice(-10).reverse();
    const fmt = (t: number) => {
      const d = new Date(t);
      return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}h${String(d.getMinutes()).padStart(2, '0')}`;
    };
    const errHtml = errs.length
      ? `<div class="errs">${errs.map((e) => `<div class="err"><small>${fmt(e.t)} · ${SUBJECT_LABEL[e.subject]} · ${esc(e.notion)}</small><p>${esc(e.prompt)}</p><span>Réponse : <s>${esc(e.given)}</s> → attendu <b>${esc(e.expected)}</b></span></div>`).join('')}</div>`
      : '<p class="muted">Aucune erreur enregistrée.</p>';

    const opt = (vals: [number | string, string][], cur: number | string) => vals.map(([v, l]) => `<option value="${v}"${v === cur ? ' selected' : ''}>${l}</option>`).join('');

    $('parent-body').innerHTML = `
      <section class="p-week">
        <h3>Temps de jeu</h3>
        <p class="big"><strong>${today} min</strong> aujourd'hui${p.dailyLimitMin ? ` sur ${p.dailyLimitMin + bonus} autorisées` : ''} · ${week} min sur 7 jours</p>
        <div class="bars">${bars}</div>
      </section>
      <section>
        <h3>Résultats par matière</h3>
        <div class="subjs">${subjects}</div>
      </section>
      <section>
        <h3>À retravailler <small>(réussite sous 80 %)</small></h3>
        ${weakHtml}
        ${untried.length ? `<p class="muted small">Pas encore travaillé : ${untried.map(esc).join(', ')}.</p>` : ''}
      </section>
      <section>
        <h3>Dernières erreurs</h3>
        ${errHtml}
      </section>
      <section class="p-settings">
        <h3>Réglages</h3>
        <label>Temps de jeu par jour <select id="set-limit">${opt([[30, '30 min'], [45, '45 min'], [60, '1 heure'], [90, '1 h 30'], [120, '2 heures'], [0, 'Sans limite']], p.dailyLimitMin)}</select></label>
        <label>Rappel de pause <select id="set-break">${opt([[20, 'toutes les 20 min'], [30, 'toutes les 30 min'], [45, 'toutes les 45 min'], [0, 'jamais']], p.breakMin)}</select></label>
        <label>Bonnes réponses par lanterne <select id="set-required">${opt([[2, '2'], [3, '3'], [4, '4'], [5, '5']], p.required)}</select></label>
        <label>Qualité graphique <select id="set-quality">${opt([['auto', 'Automatique'], ['basse', 'Basse (tablette modeste)'], ['haute', 'Haute']], p.quality)}</select></label>
        <div class="row"><button type="button" id="set-bonus">Ajouter 30 min aujourd'hui</button><span class="muted" id="bonus-msg">${bonus ? `+${bonus} min déjà ajoutées aujourd'hui` : ''}</span></div>
      </section>
      <section class="p-settings">
        <h3>Le chat</h3>
        <div class="row"><input id="set-name" maxlength="14" value="${esc(this.d.catName())}" aria-label="Nom du chat" /><button type="button" id="set-rename">Renommer</button></div>
        <h3>Code parent</h3>
        <div class="row"><input id="code1" inputmode="numeric" maxlength="4" placeholder="Nouveau code" aria-label="Nouveau code" /><input id="code2" inputmode="numeric" maxlength="4" placeholder="Confirmer" aria-label="Confirmer le code" /><button type="button" id="set-code">Changer</button></div>
        <p class="muted small" id="code-msg"></p>
      </section>
      <section class="p-danger">
        <h3>Progression</h3>
        <div class="row">
          <button type="button" id="reset-progress">Recommencer l'aventure</button>
          <button type="button" id="reset-all" class="danger">Tout effacer (aussi les résultats)</button>
        </div>
        <p class="muted small">« Recommencer l'aventure » garde les résultats et le temps de jeu. Les réglages et le code sont toujours conservés.</p>
      </section>`;

    const bind = (id: string, fn: (v: string) => void) => $(id).addEventListener('change', (e) => fn((e.target as HTMLSelectElement).value));
    bind('set-limit', (v) => this.change(() => (p.dailyLimitMin = Number(v))));
    bind('set-break', (v) => this.change(() => (p.breakMin = Number(v))));
    bind('set-required', (v) => this.change(() => (p.required = Number(v))));
    bind('set-quality', (v) => this.change(() => (p.quality = v as Quality)));
    $('set-bonus').addEventListener('click', () => this.change(() => (p.bonus[todayKey()] = (p.bonus[todayKey()] ?? 0) + 30), true));
    $('set-rename').addEventListener('click', () => {
      const v = ($('set-name') as HTMLInputElement).value.trim().replace(/[<>]/g, '').slice(0, 14);
      if (v) {
        this.d.onRename(v);
        $('set-rename').textContent = 'C\'est fait !';
      }
    });
    $('set-code').addEventListener('click', () => {
      const a = ($('code1') as HTMLInputElement).value.trim();
      const b = ($('code2') as HTMLInputElement).value.trim();
      const msg = $('code-msg');
      if (!/^\d{4}$/.test(a)) msg.textContent = 'Le code doit faire exactement 4 chiffres.';
      else if (a !== b) msg.textContent = 'Les deux codes ne sont pas identiques.';
      else {
        p.code = a;
        this.d.persist();
        msg.textContent = 'Nouveau code enregistré.';
        ($('code1') as HTMLInputElement).value = ($('code2') as HTMLInputElement).value = '';
      }
    });
    this.confirmButton('reset-progress', 'Confirmer : recommencer ?', () => this.d.onResetProgress());
    this.confirmButton('reset-all', 'Confirmer : tout effacer ?', () => this.d.onResetAll());
  }

  private change(fn: () => void, rerender = false): void {
    fn();
    this.d.persist();
    this.d.onSettings();
    if (rerender) this.render();
  }

  /** Bouton à double appui pour les actions irréversibles. */
  private confirmButton(id: string, confirmText: string, fn: () => void): void {
    const b = $(id);
    const label = b.textContent;
    let armed = false;
    b.addEventListener('click', () => {
      if (!armed) {
        armed = true;
        b.textContent = confirmText;
        b.classList.add('armed');
        setTimeout(() => {
          armed = false;
          b.textContent = label;
          b.classList.remove('armed');
        }, 4000);
        return;
      }
      $('parent').hidden = true;
      fn();
    });
  }
}
